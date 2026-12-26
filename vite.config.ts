import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { buildOffline, computeBuildVersion, readAppVersion } from './tools/build-offline';

function watercolorOfflinePlugin(buildVersion: string) {
  return {
    name: 'watercolor-offline',
    apply: 'build' as const,
    closeBundle() {
      const result = buildOffline('dist', buildVersion);
      console.log('watercolor-offline: ' + result.files.length + ' precache entries, version ' + result.version);
    },
  };
}

function watercolorVersionHtmlPlugin(appVersion: string, buildVersion: string) {
  return {
    name: 'watercolor-app-version-html',
    transformIndexHtml(html: string) {
      return html
        .split('__WATERCOLOR_APP_VERSION__').join(appVersion)
        .split('__WATERCOLOR_BUILD_VERSION__').join(buildVersion);
    },
  };
}

export default defineConfig(({ command }) => {
  const buildVersion = command === 'build' ? computeBuildVersion() : 'dev';
  const appVersion = readAppVersion();
  return {
    base: './',
    // Preact JSX plus Prefresh, so component edits hot-swap without reloading the page (and losing the painting)
    plugins: [preact(), watercolorVersionHtmlPlugin(appVersion, buildVersion), watercolorOfflinePlugin(buildVersion)],
    define: {
      __WATERCOLOR_BUILD_VERSION__: JSON.stringify(buildVersion),
      __WATERCOLOR_APP_VERSION__: JSON.stringify(appVersion),
    },
    server: { host: true },
    // the HEIC decoder (~3 MB) is its own chunk, only fetched when an iPhone photo needs it
    build: { chunkSizeWarningLimit: 3500 },
  };
});
