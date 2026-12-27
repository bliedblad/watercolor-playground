/** Resolve a curated gallery asset against the app base so `/` and `/watercolor-playground/` both work. */
export function lineArtRootUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  return new URL('line-art/', new URL(base, document.baseURI)).href;
}

export function lineArtAssetUrl(rel: string): string {
  const clean = rel.replace(/^\.\//, '').replace(/^line-art\//, '');
  return new URL(clean, lineArtRootUrl()).href;
}

export function lineArtManifestUrl(): string {
  return new URL('manifest.json', lineArtRootUrl()).href;
}
