import type { BrowserWindow, Session, WebFrameMain } from 'electron'

/** Identifier of this app, also its AppUserModelId. `.desktop` is no top-level domain, so it names no website. */
export const APP_ID = 'com.gachahub.desktop'

/**
 * YouTube refuses players that do not say who embeds them (error 153), and a file:// page sends no referrer.
 * Desktop apps are asked to send their own identifier as an https address:
 * https://developers.google.com/youtube/terms/required-minimum-functionality
 */
export const APP_REFERER = `https://${APP_ID}/`

const EMBED = 'https://www.youtube-nocookie.com/embed/'

export function identifyApp(headers: Record<string, string>): Record<string, string> {
  return Object.keys(headers).some((h) => h.toLowerCase() === 'referer')
    ? headers
    : { ...headers, Referer: APP_REFERER }
}

export function isYoutubeLink(url: string): boolean {
  try {
    const u = new URL(url)
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'youtube.com' || u.hostname.endsWith('.youtube.com'))
    )
  } catch {
    return false
  }
}

const withoutHash = (url: string): string => url.split('#')[0]

/**
 * Where a page may navigate. Depth 0 is the main window, 1 the player frame, 2 and more the frames YouTube
 * creates inside its player. `external` goes to the system browser.
 */
export function frameNavigation(nav: {
  url: string
  depth: number
  page: string
}): 'allow' | 'external' | 'deny' {
  if (nav.depth > 1) return 'allow'
  if (nav.depth === 0 && withoutHash(nav.url) === withoutHash(nav.page)) return 'allow'
  if (nav.depth === 1 && (nav.url.startsWith(EMBED) || nav.url === 'about:blank')) return 'allow'
  return isYoutubeLink(nav.url) ? 'external' : 'deny'
}

/** Electron grants everything by default; content that is not our page gets full screen only. */
export function allowPermission(
  permission: string,
  requestingUrl: string | undefined,
  page: string
): boolean {
  return (
    permission === 'fullscreen' ||
    (!!requestingUrl && withoutHash(requestingUrl) === withoutHash(page))
  )
}

function depthOf(frame: WebFrameMain | null): number {
  let depth = 0
  for (let f = frame?.parent; f; f = f.parent) depth++
  return depth
}

/** `getOverlay`: the window over the game, a page of the app too. */
export function guardSession(
  session: Session,
  getWindow: () => BrowserWindow | null,
  getOverlay: () => BrowserWindow | null = () => null
): void {
  session.webRequest.onBeforeSendHeaders({ urls: [`${EMBED}*`] }, (details, callback) =>
    callback({ requestHeaders: identifyApp(details.requestHeaders) })
  )
  const allowed = (permission: string, requestingUrl: string | undefined): boolean =>
    [getWindow(), getOverlay()].some((w) =>
      allowPermission(permission, requestingUrl, w?.webContents.getURL() ?? '')
    )
  session.setPermissionRequestHandler((_wc, permission, callback, details) =>
    callback(allowed(permission, details.requestingUrl))
  )
  // Without it a page that only asks whether it may gets yes. A frame of another site comes without its address.
  session.setPermissionCheckHandler((_wc, permission, _origin, details) =>
    allowed(permission, details.requestingUrl)
  )
}

export function guardWindow(win: BrowserWindow, openExternal: (url: string) => void): void {
  const wc = win.webContents
  // The app opens its own links through the preload API, so popups can only come from the player.
  wc.setWindowOpenHandler(({ url }) => {
    if (isYoutubeLink(url)) openExternal(url)
    return { action: 'deny' }
  })
  wc.on('will-frame-navigate', (event) => {
    const depth = event.isMainFrame ? 0 : Math.max(1, depthOf(event.frame))
    const verdict = frameNavigation({ url: event.url, depth, page: wc.getURL() })
    if (verdict === 'allow') return
    event.preventDefault()
    if (verdict === 'external') openExternal(event.url)
  })
}
