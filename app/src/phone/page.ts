import { lookOf } from '../main/first-look'
import { isAnimated, themeFor } from '../shared/game-themes'
import { addresses } from '../shared/imgUrl'
import { makeHub } from './hub'
import { OURS } from './native'
import type { ToEngine } from './protocol'

Object.assign(addresses, { images: '/_img', clips: '/_clip' })

/** The line to the Android side, which gives it when asked and only to this page. */
const port = new Promise<MessagePort>((done) => {
  window.addEventListener('message', function given(e: MessageEvent) {
    // from the app itself: no page can send a message without an origin
    if (e.data !== 'native' || e.origin !== '' || !e.ports[0]) return
    window.removeEventListener('message', given)
    done(e.ports[0])
  })
})

async function start(): Promise<void> {
  const [saved] = await Promise.all([
    fetch('/_file?path=/hub/settings.json', { headers: OURS }).then(
      (r) => (r.ok ? r.text() : ''),
      () => ''
    ),
    fetch('/_hello', { headers: OURS })
  ])
  const worker = new Worker(new URL('./engine.ts', import.meta.url), { type: 'module' })
  const tell = (m: ToEngine, transfer: Transferable[] = []): void => worker.postMessage(m, transfer)
  window.hub = makeHub(worker)
  window.phone = {
    keepPlaying: (title) => tell({ keepPlaying: title }),
    back: () => false,
    pause: () => undefined
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tell({ awake: 'seen' })
  })
  window.addEventListener('online', () => tell({ awake: 'online' }))
  void port.then((p) => tell({ port: p }, [p]))

  // what the Windows app writes in the address of its page (src/main/index.ts)
  const look = lookOf(saved)
  const theme = themeFor(look, look.lastGame)
  const query = new URLSearchParams({
    theme,
    ...(look.light && isAnimated(theme) ? { light: 'on' } : {}),
    intro: look.intro ? 'on' : 'off',
    voice: look.introVoice ? 'on' : 'off'
  })
  history.replaceState(null, '', `?${query}`)
  await import('../renderer/src/main')
  const watch = new MutationObserver(() => {
    // the page is there, and the animation is not, or not any more
    if (!document.querySelector('.shell, .startup-error') || document.querySelector('.intro'))
      return
    watch.disconnect()
    tell({ begun: true })
  })
  watch.observe(document.getElementById('root')!, { childList: true, subtree: true })
}
void start()
