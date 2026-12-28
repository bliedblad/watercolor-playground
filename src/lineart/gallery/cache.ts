import type { LineArtItem } from './manifest';

const DB_NAME = 'watercolor-line-art';
const DB_VERSION = 1;
const PAIRS = 'pairs';

export interface CachedPair {
  id: string;
  item: LineArtItem;
  reference: Blob;
  lineArt: Blob;
  thumbnail: Blob | null;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PAIRS)) db.createObjectStore(PAIRS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open the curated gallery cache'));
  });
}

function reqAsPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Curated gallery cache request failed'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => Promise<T> | T): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(PAIRS, mode);
    const store = tx.objectStore(PAIRS);
    const result = await fn(store);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Curated gallery cache transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('Curated gallery cache transaction aborted'));
    });
    return result;
  } finally {
    db.close();
  }
}

/** Ask the browser to keep IndexedDB data, so iPad Safari / PWA is less likely to evict opened pairs. */
export async function persistGalleryStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* persistence is best-effort */
  }
}

export async function listCachedPairs(): Promise<CachedPair[]> {
  try {
    const rows = await withStore('readonly', store => reqAsPromise(store.getAll() as IDBRequest<CachedPair[]>));
    return rows.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function getCachedPair(id: string): Promise<CachedPair | null> {
  try {
    const row = await withStore('readonly', store => reqAsPromise(store.get(id) as IDBRequest<CachedPair | undefined>));
    return row ?? null;
  } catch {
    return null;
  }
}

export async function putCachedPair(pair: CachedPair): Promise<void> {
  await persistGalleryStorage();
  await withStore('readwrite', store => reqAsPromise(store.put(pair)));
}

export async function deleteCachedPair(id: string): Promise<void> {
  await withStore('readwrite', store => reqAsPromise(store.delete(id)));
}

export async function clearCachedPairs(): Promise<void> {
  await withStore('readwrite', store => reqAsPromise(store.clear()));
}
