const INITIALS = 'initials:'

/** In place of the address of a picture, for a character no source has a picture of. */
export const initialsImage = (name: string): string => INITIALS + name

/** The first letters of a name, on a colour of its own. */
function drawInitials(name: string): string {
  // "[Symbol of Peace] All Might", "WarGreymon (SP Ver.)": what is in brackets is no name
  const plain = name.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').trim() || name
  const letters = (plain.match(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu) ?? ['?'])
    .filter((w, i) => i === 0 || !/^(?:of|the|and)$/i.test(w))
    .slice(0, 2)
    .map((w) => [...w][0].toUpperCase())
    .join('')
  let hue = 0
  for (const c of name) hue = (hue * 31 + c.codePointAt(0)!) % 360
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">` +
    `<rect width="256" height="256" fill="hsl(${hue} 32% 26%)"/>` +
    `<text x="128" y="132" fill="hsl(${hue} 45% 88%)" font-family="sans-serif" font-size="96" ` +
    `font-weight="600" text-anchor="middle" dominant-baseline="central">${letters}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** Where the pictures are asked for; the Android app has addresses of its own. */
export const addresses = { images: 'img://cache/image', clips: 'img://clips/image' }

/**
 * Renderer-safe image URL. The img:// handler in main only reads the `src` query parameter
 * (it derives the cache file name itself), so the path segment is cosmetic.
 */
export function toImgUrl(remote: string): string {
  if (remote.startsWith(INITIALS)) return drawInitials(remote.slice(INITIALS.length))
  return `${addresses.images}?src=${encodeURIComponent(remote)}`
}

/** The same for an animation of a skill, which is never saved. */
export const toClipUrl = (remote: string): string =>
  `${addresses.clips}?src=${encodeURIComponent(remote)}`

/** Images the app never downloads: robots.txt of this host answers 403. */
export function isBlockedImage(remote: string): boolean {
  try {
    return new URL(remote).hostname === 'img.game8.co'
  } catch {
    return false
  }
}
