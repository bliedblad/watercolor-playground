import { signal } from '@preact/signals';
import type { AppStore } from '../app/store';
import { showToast } from '../app/toast';

const DB_NAME = 'watercolor-gallery';
const STORE = 'paintings';
const DB_VERSION = 1;

export interface GalleryItem {
  id: string;
  created: number;
  thumbnail: Blob;
  project: Blob;
}

export interface GalleryView {
  id: string;
  created: number;
  thumbUrl: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open the gallery'));
  });
}

function reqAsPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Gallery request failed'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => Promise<T> | T): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    const result = await fn(store);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Gallery transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('Gallery transaction aborted'));
    });
    return result;
  } finally {
    db.close();
  }
}

/** IndexedDB gallery of saved paintings: thumbnail plus the serialized `.wcp` project. */
export class GalleryStore {
  readonly items = signal<GalleryView[]>([]);
  readonly busy = signal<'saving' | 'opening' | 'loading' | null>(null);
  private urls: string[] = [];

  constructor(private app: AppStore) {}

  async refresh() {
    this.busy.value = this.busy.peek() ?? 'loading';
    try {
      const rows = await withStore('readonly', store => reqAsPromise(store.getAll() as IDBRequest<GalleryItem[]>));
      rows.sort((a, b) => b.created - a.created);
      this.revoke();
      this.items.value = rows.map(row => {
        const thumbUrl = URL.createObjectURL(row.thumbnail);
        this.urls.push(thumbUrl);
        return { id: row.id, created: row.created, thumbUrl };
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not load the gallery');
    } finally {
      if (this.busy.peek() === 'loading') this.busy.value = null;
    }
  }

  async save() {
    if (this.busy.peek() || this.app.project.busy.peek()) return;
    this.busy.value = 'saving';
    try {
      const { blob, thumbnail } = await this.app.project.serialize();
      const thumb = thumbnail ?? await this.fallbackThumb();
      const item: GalleryItem = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        created: Date.now(),
        thumbnail: thumb,
        project: blob,
      };
      await withStore('readwrite', store => reqAsPromise(store.put(item)));
      await this.refresh();
      showToast('Saved to gallery');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save to the gallery');
    } finally {
      this.busy.value = null;
    }
  }

  async open(id: string) {
    if (this.busy.peek() || this.app.project.busy.peek()) return;
    this.busy.value = 'opening';
    try {
      const row = await withStore('readonly', store => reqAsPromise(store.get(id) as IDBRequest<GalleryItem | undefined>));
      if (!row) throw new Error('That gallery painting is gone');
      const file = new File([row.project], 'gallery.wcp', { type: 'application/octet-stream' });
      await this.app.project.open(file, 'gallery painting');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not open that gallery painting');
    } finally {
      this.busy.value = null;
    }
  }

  async remove(id: string) {
    try {
      await withStore('readwrite', store => reqAsPromise(store.delete(id)));
      await this.refresh();
      showToast('Removed from gallery');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not delete that painting');
    }
  }

  private async fallbackThumb(): Promise<Blob> {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f6f3ec';
    ctx.fillRect(0, 0, 160, 160);
    return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('could not encode thumbnail'))), 'image/png'));
  }

  private revoke() {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }
}
