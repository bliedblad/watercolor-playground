import { computed, signal } from '@preact/signals';
import type { AppStore } from '../../app/store';
import { showToast } from '../../app/toast';
import { getCachedPair, listCachedPairs, putCachedPair, type CachedPair } from './cache';
import { findCategory, itemsInCategory, parseLineArtManifest, type LineArtCategory, type LineArtItem, type LineArtManifest } from './manifest';
import { lineArtAssetUrl, lineArtManifestUrl } from './urls';

export type GalleryStatus = 'idle' | 'loading' | 'ready' | 'offline';

async function fetchBlob(url: string): Promise<Blob> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Could not download that gallery image');
  return response.blob();
}

export class CuratedGalleryStore {
  readonly open = signal(false);
  readonly status = signal<GalleryStatus>('idle');
  readonly manifest = signal<LineArtManifest | null>(null);
  readonly categoryId = signal<string | null>(null);
  readonly subcategoryId = signal<string | null>(null);
  readonly cachedIds = signal<string[]>([]);
  readonly cachedItems = signal<LineArtItem[]>([]);
  readonly cachedThumbs = signal<Record<string, string>>({});
  private thumbUrls: string[] = [];
  readonly loadingId = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly categories = computed(() => this.manifest.value?.categories ?? []);
  readonly selectedCategory = computed<LineArtCategory | null>(() => {
    const id = this.categoryId.value;
    return id ? findCategory(this.categories.value, id) : null;
  });
  readonly subcategories = computed(() => this.selectedCategory.value?.children ?? []);
  readonly visibleItems = computed(() => {
    const manifest = this.manifest.value;
    const source = manifest?.items ?? this.cachedItems.value;
    const categoryId = this.categoryId.value;
    const subcategoryId = this.subcategoryId.value;
    if (!categoryId) return source;
    if (subcategoryId) return itemsInCategory(source, [categoryId, subcategoryId]);
    return itemsInCategory(source, [categoryId]);
  });

  constructor(private app: AppStore) {}

  countFor(path: string[]): number {
    const items = this.manifest.value?.items ?? this.cachedItems.value;
    return itemsInCategory(items, path).length;
  }

  isCached(id: string) { return this.cachedIds.value.includes(id); }

  thumbUrl(item: LineArtItem): string {
    const cached = this.cachedThumbs.value[item.id];
    if (cached && (this.status.value === 'offline' || !item.thumbnail)) return cached;
    return item.thumbnail ? lineArtAssetUrl(item.thumbnail) : (cached ?? '');
  }

  async show() {
    this.open.value = true;
    this.app.closePopovers();
    await this.refreshCache();
    await this.fetchManifest();
  }

  hide() {
    this.open.value = false;
    this.loadingId.value = null;
  }

  selectCategory(id: string | null) {
    this.categoryId.value = id;
    this.subcategoryId.value = null;
  }

  selectSubcategory(id: string | null) {
    this.subcategoryId.value = id;
  }

  async retry() {
    await this.refreshCache();
    await this.fetchManifest();
  }

  async fetchManifest() {
    this.status.value = 'loading';
    this.error.value = null;
    try {
      const response = await fetch(lineArtManifestUrl(), { cache: 'no-cache' });
      if (!response.ok) throw new Error('Could not load the curated gallery');
      const parsed = parseLineArtManifest(await response.json());
      this.manifest.value = parsed;
      this.status.value = 'ready';
    } catch {
      this.manifest.value = null;
      this.status.value = 'offline';
      this.error.value = 'Connect to the internet to browse the curated gallery';
    }
  }

  async loadItem(item: LineArtItem) {
    if (this.loadingId.peek()) return;
    this.loadingId.value = item.id;
    try {
      const pair = await this.resolvePair(item);
      const ok = await this.app.loadCuratedPair(pair.reference, pair.lineArt, item.title);
      if (ok) this.hide();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not load that gallery pair');
    } finally {
      this.loadingId.value = null;
    }
  }

  private async refreshCache() {
    const rows = await listCachedPairs();
    for (const url of this.thumbUrls) URL.revokeObjectURL(url);
    this.thumbUrls = [];
    const thumbs: Record<string, string> = {};
    for (const row of rows) {
      const blob = row.thumbnail ?? row.reference;
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      this.thumbUrls.push(url);
      thumbs[row.id] = url;
    }
    this.cachedIds.value = rows.map(r => r.id);
    this.cachedItems.value = rows.map(r => r.item);
    this.cachedThumbs.value = thumbs;
  }

  private async resolvePair(item: LineArtItem): Promise<{ reference: Blob; lineArt: Blob }> {
    try {
      const [reference, lineArt, thumbnail] = await Promise.all([
        fetchBlob(lineArtAssetUrl(item.reference)),
        fetchBlob(lineArtAssetUrl(item.lineArt)),
        item.thumbnail ? fetchBlob(lineArtAssetUrl(item.thumbnail)).catch(() => null) : Promise.resolve(null),
      ]);
      const cached: CachedPair = { id: item.id, item, reference, lineArt, thumbnail, savedAt: Date.now() };
      try {
        await putCachedPair(cached);
        await this.refreshCache();
      } catch {
        /* keep going even if the pair could not be saved offline */
      }
      return { reference, lineArt };
    } catch (networkError) {
      const cached = await getCachedPair(item.id);
      if (cached) return { reference: cached.reference, lineArt: cached.lineArt };
      throw networkError instanceof Error ? networkError : new Error('Connect to the internet to browse the curated gallery');
    }
  }
}
