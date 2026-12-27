import { useEffect } from 'preact/hooks';
import { useApp } from '../../app/context';
import { Icon } from '../../ui/Icon';
import type { LineArtItem } from './manifest';

function countLabel(n: number) {
  return n === 0 ? 'Coming soon' : String(n);
}

function GalleryCard({ item, thumb, cached, loading, onOpen }: {
  item: LineArtItem; thumb: string; cached: boolean; loading: boolean; onOpen: () => void;
}) {
  return (
    <button class={`gallery-card${loading ? ' loading' : ''}`} data-gallery-item={item.id} onClick={onOpen} disabled={loading}>
      <span class="gallery-thumb-wrap">
        {thumb
          ? <img src={thumb} alt="" loading="lazy" width={item.width || 320} height={item.height || 240} />
          : <span class="gallery-thumb-fallback" />}
        {cached && <span class="gallery-saved">Saved offline</span>}
        {loading && <span class="gallery-loading">Loading pair…</span>}
      </span>
      <span class="gallery-card-title">{item.title}</span>
      <span class="gallery-card-meta">{item.artist || 'Unknown artist'}</span>
      <span class="gallery-card-meta">{item.width} × {item.height}</span>
    </button>
  );
}

/** Full-screen curated gallery: live-fetched categories, lazy thumbnails, tap to load a pair. */
export function GalleryPanel() {
  const app = useApp();
  const gallery = app.curatedGallery;
  const open = gallery.open.value;
  const status = gallery.status.value;
  const categories = gallery.categories.value;
  const categoryId = gallery.categoryId.value;
  const subcategoryId = gallery.subcategoryId.value;
  const subcategories = gallery.subcategories.value;
  const items = gallery.visibleItems.value;
  const loadingId = gallery.loadingId.value;
  const cachedIds = gallery.cachedIds.value;
  const offlineItems = gallery.cachedItems.value;
  const allCount = gallery.manifest.value?.items.length ?? offlineItems.length;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); gallery.hide(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, gallery]);

  if (!open) return null;

  const showOffline = status === 'offline';
  const gridItems = showOffline && !gallery.manifest.value ? offlineItems : items;

  return (
    <div class="gallery-backdrop" data-gallery-modal="" role="presentation"
      onClick={e => { if (e.target === e.currentTarget) gallery.hide(); }}>
      <div class="gallery-sheet" role="dialog" aria-modal="true" aria-labelledby="curated-gallery-title">
        <div class="gallery-head">
          <div>
            <h2 id="curated-gallery-title">Curated Gallery</h2>
            <p>Public-domain reference photos with matching line art.</p>
          </div>
          <button class="icon" title="Close" onClick={() => gallery.hide()}><Icon name="close" size={18} /></button>
        </div>

        {status === 'loading' && <p class="gallery-status">Loading the curated gallery…</p>}

        {showOffline && (
          <div class="gallery-offline" data-gallery-offline="">
            <p>Connect to the internet to browse the curated gallery</p>
            <button class="gallery-retry" onClick={() => void gallery.retry()}>Retry</button>
            {offlineItems.length > 0 && <p class="gallery-offline-note">Pairs you opened before are still available below.</p>}
          </div>
        )}

        {(status === 'ready' || (showOffline && offlineItems.length > 0)) && <>
          <div class="gallery-pills" role="tablist" aria-label="Gallery categories">
            <button class={!categoryId ? 'on' : ''} onClick={() => gallery.selectCategory(null)}>
              All <i>{allCount}</i>
            </button>
            {categories.map(category => {
              const n = gallery.countFor([category.id]);
              return (
                <button key={category.id} class={categoryId === category.id ? 'on' : ''}
                  onClick={() => gallery.selectCategory(category.id)}>
                  {category.label} <i>{n}</i>
                </button>
              );
            })}
          </div>

          {categoryId && subcategories.length > 0 && (
            <div class="gallery-pills gallery-subpills" role="tablist" aria-label="Gallery subcategories">
              <button class={!subcategoryId ? 'on' : ''} onClick={() => gallery.selectSubcategory(null)}>
                All {gallery.selectedCategory.value?.label} <i>{gallery.countFor([categoryId])}</i>
              </button>
              {subcategories.map(sub => {
                const n = gallery.countFor([categoryId, sub.id]);
                return (
                  <button key={sub.id} class={`${subcategoryId === sub.id ? 'on' : ''}${n === 0 ? ' empty' : ''}`}
                    onClick={() => gallery.selectSubcategory(sub.id)}>
                    {sub.label} <i>{countLabel(n)}</i>
                  </button>
                );
              })}
            </div>
          )}

          {gridItems.length === 0
            ? <p class="gallery-status">{subcategoryId && gallery.countFor([categoryId!, subcategoryId]) === 0 ? 'Coming soon' : 'No pictures in this category yet.'}</p>
            : <div class="gallery-grid">
              {gridItems.map(item => (
                <GalleryCard key={item.id} item={item} thumb={gallery.thumbUrl(item)} cached={cachedIds.includes(item.id)}
                  loading={loadingId === item.id} onOpen={() => void gallery.loadItem(item)} />
              ))}
            </div>}
        </>}
      </div>
    </div>
  );
}
