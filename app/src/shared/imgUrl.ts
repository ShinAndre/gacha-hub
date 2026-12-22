/**
 * Renderer-safe image URL. The img:// handler in main only reads the `src` query parameter
 * (it derives the cache file name itself), so the path segment is cosmetic.
 */
export function toImgUrl(remote: string): string {
  return `img://cache/image?src=${encodeURIComponent(remote)}`
}

/** Images the app never downloads: robots.txt of this host answers 403. */
export function isBlockedImage(remote: string): boolean {
  try {
    return new URL(remote).hostname === 'img.game8.co'
  } catch {
    return false
  }
}
