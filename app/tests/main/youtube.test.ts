import { describe, expect, it } from 'vitest'
import {
  APP_REFERER,
  allowPermission,
  frameNavigation,
  guardSession,
  identifyApp,
  isYoutubeLink
} from '../../src/main/youtube'

const page = 'file:///C:/app/index.html'
const embed = 'https://www.youtube-nocookie.com/embed/videoseries?list=x'

describe('isYoutubeLink', () => {
  it.each([
    'https://www.youtube.com/watch?v=x',
    'https://youtube.com/',
    'https://music.youtube.com/x'
  ])('%s', (u) => expect(isYoutubeLink(u)).toBe(true))
  it.each([
    'http://www.youtube.com/',
    'https://youtube.com.evil.test/',
    'https://evilyoutube.com/',
    'https://www.youtube.com@evil.test/',
    'https://evil.test/?u=https://www.youtube.com/',
    'file:///c:/x',
    'nope'
  ])('not %s', (u) => expect(isYoutubeLink(u)).toBe(false))
})

describe('identifyApp', () => {
  it('adds the app identity only when there is no referrer', () => {
    expect(identifyApp({ A: '1' })).toEqual({ A: '1', Referer: APP_REFERER })
    expect(identifyApp({ referer: 'https://x.test/' })).toEqual({ referer: 'https://x.test/' })
  })
  it('is not the address of a real site', () => {
    // .desktop is not a top-level domain
    expect(new URL(APP_REFERER).hostname).toBe('com.gachahub.desktop')
  })
})

describe('frameNavigation', () => {
  const nav = (url: string, depth: number): string => frameNavigation({ url, depth, page })
  it('the main window stays on its own page', () => {
    expect(nav(page, 0)).toBe('allow')
    expect(nav(`${page}#x`, 0)).toBe('allow')
    expect(nav('https://evil.test/', 0)).toBe('deny')
    expect(nav('file:///C:/other.html', 0)).toBe('deny')
    expect(nav('https://www.youtube.com/watch?v=x', 0)).toBe('external')
  })
  it('in development a reload of the dev server is allowed', () => {
    const dev = 'http://localhost:5173/'
    expect(frameNavigation({ url: dev, depth: 0, page: dev })).toBe('allow')
  })
  it('the player frame stays on the embed', () => {
    expect(nav(embed, 1)).toBe('allow')
    expect(nav('about:blank', 1)).toBe('allow')
    expect(nav('https://www.youtube-nocookie.com/other', 1)).toBe('deny')
    expect(nav('https://www.youtube.com/watch?v=x', 1)).toBe('external')
    expect(nav('https://evil.test/', 1)).toBe('deny')
  })
  it('frames inside the player are left to YouTube', () => {
    expect(nav('https://ads.test/', 2)).toBe('allow')
  })
})

describe('guardSession', () => {
  it('questions about a permission get the same answer as requests', () => {
    type Check = (
      wc: unknown,
      permission: string,
      origin: string,
      details: { requestingUrl?: string }
    ) => boolean
    let check: Check = () => true
    const session = {
      webRequest: { onBeforeSendHeaders: () => {} },
      setPermissionRequestHandler: () => {},
      setPermissionCheckHandler: (c: Check) => (check = c)
    }
    guardSession(session as never, () => ({ webContents: { getURL: () => `${page}#x` } }) as never)
    expect(
      check(null, 'fullscreen', 'https://www.youtube-nocookie.com', { requestingUrl: embed })
    ).toBe(true)
    expect(
      check(null, 'geolocation', 'https://www.youtube-nocookie.com', { requestingUrl: embed })
    ).toBe(false)
    // a frame of another site does not say its address
    expect(check(null, 'media', 'https://www.youtube-nocookie.com', {})).toBe(false)
    expect(check(null, 'clipboard-sanitized-write', 'file:///', { requestingUrl: page })).toBe(true)
  })
})

describe('allowPermission', () => {
  it('the player may only go full screen; the app page keeps its permissions', () => {
    expect(allowPermission('fullscreen', embed, page)).toBe(true)
    expect(allowPermission('notifications', embed, page)).toBe(false)
    expect(allowPermission('media', undefined, page)).toBe(false)
    expect(allowPermission('clipboard-sanitized-write', page, page)).toBe(true)
  })
})
