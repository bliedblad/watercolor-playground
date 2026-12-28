import type { RefRect } from '../engine/Engine';

/** Map `rect` by the same move / scale that takes `from` to `to`. */
export function mapRect(rect: RefRect, from: RefRect, to: RefRect): RefRect {
  if (from.w === 0 || from.h === 0) return { ...rect };
  const sx = to.w / from.w, sy = to.h / from.h;
  return {
    x: to.x + (rect.x - from.x) * sx,
    y: to.y + (rect.y - from.y) * sy,
    w: rect.w * sx,
    h: rect.h * sy,
  };
}

/** Smallest axis-aligned box covering both rectangles. */
export function unionRect(a: RefRect, b: RefRect): RefRect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Fit `imageAspect` (width / height) inside `box`, centred, without stretching. */
export function containInBox(box: RefRect, imageAspect: number, docAspect: number): RefRect {
  const boxAspect = (box.w / box.h) * docAspect;
  let w = box.w, h = box.h;
  if (imageAspect > boxAspect) h = (box.w * docAspect) / imageAspect;
  else w = (box.h * imageAspect) / docAspect;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** The rectangle that fits `imageAspect` as large as possible on the paper. */
export function fittedRect(imageAspect: number, docAspect: number): RefRect {
  const k = imageAspect / docAspect;
  const w = k > 1 ? 1 : k, h = k > 1 ? 1 / k : 1;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

export function sameSize(a: { width: number; height: number } | null, b: { width: number; height: number } | null) {
  return !!a && !!b && a.width === b.width && a.height === b.height;
}

export function rectsClose(a: RefRect, b: RefRect) {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}
