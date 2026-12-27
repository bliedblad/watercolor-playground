import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const SKIP = new Set(['sw.js', 'version.json']);
const SOURCE_ROOTS = ['src', 'public', 'index.html', 'vite.config.ts', 'package.json', 'tools/build-offline.ts'];
const OPTIONAL_CHUNK = /heic/i;

function walk(dir: string, base: string, out: string[]) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(base, abs).split(path.sep).join('/');
    if (entry.isDirectory()) {
      // curated gallery assets stay network-fetched; never bloat the install-time precache
      if (rel === 'line-art' || rel.startsWith('line-art/')) continue;
      walk(abs, base, out);
    }
    else if (!SKIP.has(rel) && !rel.endsWith('.map') && !rel.startsWith('line-art/')) out.push(rel);
  }
}

function sha256(buf: Buffer) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function collectSourceFiles(root: string, rel: string, out: string[]) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return;
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(abs)) collectSourceFiles(root, path.join(rel, entry), out);
    return;
  }
  out.push(rel.split(path.sep).join('/'));
}

export function readAppVersion(root = process.cwd()) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version?: string };
  return String(pkg.version || '0.0.0');
}

export function computeBuildVersion(root = process.cwd()) {
  const files: string[] = [];
  for (const rel of SOURCE_ROOTS) collectSourceFiles(root, rel, files);
  files.sort();
  const hashed = files.map((rel) => rel + ':' + sha256(fs.readFileSync(path.join(root, rel))));
  return sha256(Buffer.from(hashed.join('\n'))).slice(0, 16);
}

function swSource(version: string, files: string[], runtimeFiles: string[]) {
  return `/* Watercolor service worker: atomic versioned offline cache. Generated at build time. */
const VERSION = ${JSON.stringify(version)};
const CACHE = 'watercolor-app-' + VERSION;
const PRECACHE = ${JSON.stringify(files, null, 2)};
const RUNTIME = ${JSON.stringify(runtimeFiles, null, 2)};

const scopeUrl = (file) => new URL(file, self.registration.scope).href;

function isAppNavigation(url) {
  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath) && url.pathname + '/' !== scopePath) return false;
  return true;
}

function isVersionManifest(url) {
  return url.pathname.endsWith('/version.json');
}

function isServiceWorkerScript(url) {
  return url.pathname.endsWith('/sw.js');
}

function isRuntimeAsset(url) {
  return RUNTIME.some((file) => url.pathname.endsWith('/' + file.replace(/^\\.\\//, '')));
}

function isLineArtAsset(url) {
  return url.pathname.includes('/line-art/');
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (file) => {
      const request = new Request(scopeUrl(file), { cache: 'reload' });
      const response = await fetch(request);
      if (!response.ok) throw new Error('Precache failed: ' + file + ' (' + response.status + ')');
      await cache.put(scopeUrl(file), response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((name) => {
      if (name.startsWith('watercolor-app-') && name !== CACHE) return caches.delete(name);
      return Promise.resolve();
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function cachedOrNetwork(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && isRuntimeAsset(new URL(request.url))) {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkOnly(request) {
  return fetch(request, { cache: 'no-store' });
}

async function navigationResponse(request) {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  const offlineUrl = scopeUrl('./offline.html');
  const indexUrl = scopeUrl('./index.html');
  const rootUrl = scopeUrl('./');

  if (url.pathname.endsWith('/offline.html')) {
    const offline = await cache.match(offlineUrl, { ignoreSearch: true });
    if (offline) return offline;
  }

  const direct = await cache.match(request, { ignoreSearch: true });
  if (direct) return direct;

  const isRoot = url.href === rootUrl || url.pathname === new URL(self.registration.scope).pathname
    || url.pathname === new URL(self.registration.scope).pathname.replace(/\\/$/, '')
    || url.pathname.endsWith('/index.html');
  if (isRoot) {
    const index = await cache.match(indexUrl, { ignoreSearch: true })
      || await cache.match(rootUrl, { ignoreSearch: true });
    if (index) return index;
  }

  try {
    const networked = await fetch(request);
    if (networked && networked.ok) return networked;
  } catch (err) {}

  const offline = await cache.match(offlineUrl, { ignoreSearch: true });
  if (offline) return offline;
  return new Response('Please connect to the internet', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!isAppNavigation(url)) return;
  if (isServiceWorkerScript(url) || isVersionManifest(url) || isLineArtAsset(url)) {
    event.respondWith(networkOnly(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request));
    return;
  }
  event.respondWith(cachedOrNetwork(request).catch(() => fetch(request)));
});
`;
}

export function writeVersionManifest(outDir: string, version: string, builtAt = new Date().toISOString(), appVersion = readAppVersion()) {
  const payload = { version, appVersion, builtAt };
  fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify(payload, null, 2) + '\n');
  return payload;
}

export function buildOffline(outDir: string, version = computeBuildVersion()) {
  writeVersionManifest(outDir, version, new Date().toISOString(), readAppVersion());

  const files: string[] = [];
  walk(outDir, outDir, files);
  files.sort();

  const required = ['index.html', 'offline.html', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-512.png'];
  for (const name of required) {
    if (!files.includes(name)) throw new Error('Build is missing ' + name);
  }

  const runtime: string[] = [];
  const precache = ['./', './index.html'];
  for (const rel of files) {
    const entry = './' + rel;
    if (OPTIONAL_CHUNK.test(rel)) {
      runtime.push(entry);
      continue;
    }
    if (!precache.includes(entry)) precache.push(entry);
  }

  const swPath = path.join(outDir, 'sw.js');
  fs.writeFileSync(swPath, swSource(version, precache, runtime));
  return { version, files: precache, runtime };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  const outDir = path.resolve(process.argv[2] || 'dist');
  const result = buildOffline(outDir);
  console.log('Wrote ' + path.join(outDir, 'sw.js') + ' (' + result.version + ', ' + result.files.length + ' files)');
}
