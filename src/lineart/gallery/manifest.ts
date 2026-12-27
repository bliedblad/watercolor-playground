export interface LineArtItem {
  id: string;
  title: string;
  categoryPath: string[];
  width: number;
  height: number;
  reference: string;
  lineArt: string;
  thumbnail: string;
  artist: string;
  sourceUrl: string;
  license: string;
  source?: string;
}

export interface LineArtCategory {
  id: string;
  label: string;
  children?: LineArtCategory[];
  items?: LineArtItem[];
}

export interface LineArtManifest {
  version: number;
  categories: LineArtCategory[];
  items: LineArtItem[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asNumber(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseItem(raw: unknown, fallbackPath: string[]): LineArtItem | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const path = Array.isArray(raw.categoryPath)
    ? raw.categoryPath.filter((p): p is string => typeof p === 'string')
    : fallbackPath;
  return {
    id: raw.id,
    title: asString(raw.title, raw.id),
    categoryPath: path.length ? path : fallbackPath,
    width: asNumber(raw.width),
    height: asNumber(raw.height),
    reference: asString(raw.reference),
    lineArt: asString(raw.lineArt),
    thumbnail: asString(raw.thumbnail),
    artist: asString(raw.artist),
    sourceUrl: asString(raw.sourceUrl),
    license: asString(raw.license),
    source: typeof raw.source === 'string' ? raw.source : undefined,
  };
}

function parseCategory(raw: unknown, parentPath: string[]): LineArtCategory | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const path = [...parentPath, raw.id];
  const children = Array.isArray(raw.children)
    ? raw.children.map(child => parseCategory(child, path)).filter((c): c is LineArtCategory => c !== null)
    : undefined;
  const items = Array.isArray(raw.items)
    ? raw.items.map(item => parseItem(item, path)).filter((i): i is LineArtItem => i !== null)
    : undefined;
  return {
    id: raw.id,
    label: asString(raw.label, raw.id),
    children,
    items,
  };
}

function collectItems(category: LineArtCategory, into: LineArtItem[], seen: Set<string>) {
  for (const item of category.items ?? []) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    into.push(item);
  }
  for (const child of category.children ?? []) collectItems(child, into, seen);
}

/** Parse the live `line-art/manifest.json` tree, including nested children and a flat `items` list. */
export function parseLineArtManifest(raw: unknown): LineArtManifest {
  if (!isRecord(raw)) throw new Error('The curated gallery list could not be read');
  const categories = Array.isArray(raw.categories)
    ? raw.categories.map(c => parseCategory(c, [])).filter((c): c is LineArtCategory => c !== null)
    : [];
  const items: LineArtItem[] = [];
  const seen = new Set<string>();
  for (const category of categories) collectItems(category, items, seen);
  if (Array.isArray(raw.items)) {
    for (const entry of raw.items) {
      const item = parseItem(entry, []);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return { version: asNumber(raw.version, 1), categories, items };
}

export function itemsInCategory(items: LineArtItem[], path: string[]): LineArtItem[] {
  if (!path.length) return items;
  return items.filter(item => path.every((id, i) => item.categoryPath[i] === id));
}

export function findCategory(categories: LineArtCategory[], id: string): LineArtCategory | null {
  for (const category of categories) {
    if (category.id === id) return category;
    const nested = category.children ? findCategory(category.children, id) : null;
    if (nested) return nested;
  }
  return null;
}
