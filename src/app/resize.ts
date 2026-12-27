import { signal } from '@preact/signals';

/** Bumped on every window resize so layout-dependent effects (ghosts, frames, thumbnails) re-run. */
export const resizeTick = signal(0);
export const bumpResize = () => { resizeTick.value++; };

/**
 * iPad rotate and lock/unlock fire resize, orientationchange, visualViewport, pageshow
 * and visibilitychange, often with a transient empty viewport. Re-apply after layout settles.
 */
export function bindViewportResize(onResize: () => void): () => void {
  let raf = 0;
  let t0 = 0, t1 = 0;
  const apply = () => { onResize(); };
  const schedule = () => {
    apply();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(apply);
    window.clearTimeout(t0);
    window.clearTimeout(t1);
    t0 = window.setTimeout(apply, 50);
    t1 = window.setTimeout(apply, 300);
  };
  const onVisible = () => { if (document.visibilityState === 'visible') schedule(); };
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', onVisible);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  return () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(t0);
    window.clearTimeout(t1);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('orientationchange', schedule);
    window.removeEventListener('pageshow', schedule);
    document.removeEventListener('visibilitychange', onVisible);
    window.visualViewport?.removeEventListener('resize', schedule);
    window.visualViewport?.removeEventListener('scroll', schedule);
  };
}

/** Bumped whenever the sheet is zoomed or panned, so overlays placed on the paper follow it. */
export const viewTick = signal(0);
export const bumpView = () => { viewTick.value++; };
