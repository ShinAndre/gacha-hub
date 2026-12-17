/**
 * Renderer-safe image URL. The img:// handler in main only reads the `src` query parameter
 * (it derives the cache file name itself), so the path segment is cosmetic.
 */
export function toImgUrl(remote: string): string {
  return `img://cache/image?src=${encodeURIComponent(remote)}`
}
