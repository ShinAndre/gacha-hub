import { isAddedId } from '../../../shared/added-id'
import { GAMES } from '../../../shared/games'
import { GAME_ART, GAME_EMBLEMS, GAME_ICONS, VOICES } from './gameIcons'
import { TITLES } from './introTitles'

// Moments of the animation, in ms.
/** the shooting star arrives */
const HIT = 620
/** the cards come out */
const FAN = 660
/** they turn, one after the other */
const TURN = 1180
const TITLE = 1500
/** a voice says it, while the title is being written */
const SAY = 1600
const VOLUME = 0.7
/** a gleam on logos and title */
const GLEAM = 2150
/** the logos go to the menu, and the page appears */
const LEAVE = 2850
const END = 3950
/** Longest wait for logos, letters and the page below. */
const READY = 1200
/** Frames on time, one after the other, that tell the page has been drawn. */
const CALM = 12

const OUT = 'cubic-bezier(.16,1,.3,1)'
const IN_OUT = 'cubic-bezier(.65,0,.2,1)'
const TURN_AROUND = Math.PI * 2

/** From one icon to the next, in icons. */
const GAP = 1.24

/** Numbers that look random and are the same every time. */
function numbers(seed: number): () => number {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const box = (
  className: string,
  parent: Element,
  style: Record<string, string> = {}
): HTMLElement => {
  const e = document.createElement('div')
  e.className = className
  for (const [name, value] of Object.entries(style)) e.style.setProperty(name, value)
  parent.append(e)
  return e
}

interface Particle {
  /** where it starts, from the centre */
  x: number
  y: number
  /** how far it goes */
  far: number
  angle: number
  start: number
  life: number
  width: number
  colour: string
}

/**
 * Plays the animation inside `root` and calls `onEnd` once, also when there is nothing to play: no animations here, or a
 * person who asked for less motion. With `voice` the name is also heard. Returns what stops it without a word.
 */
export function playIntro(root: HTMLElement, onEnd: () => void, voice = false): () => void {
  const page = document.documentElement
  const playing: Animation[] = []
  let frame = 0
  let stopped = false
  let leaving = false
  let said: HTMLAudioElement | undefined

  const stop = (): void => {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(frame)
    for (const a of playing) a.cancel()
    said?.pause()
    window.removeEventListener('keydown', onKey, true)
    root.removeEventListener('click', skip)
    delete page.dataset.intro
    root.replaceChildren()
  }
  const end = (): void => {
    if (stopped) return
    stop()
    onEnd()
  }
  const skip = (): void => {
    if (leaving || stopped) return
    leaving = true
    said?.pause()
    delete page.dataset.intro
    const fade = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' })
    playing.push(fade)
    fade.finished.then(end, () => undefined)
  }
  const onKey = (e: KeyboardEvent): void => {
    // for the animation, not for the page below
    e.preventDefault()
    e.stopPropagation()
    skip()
  }

  if (
    typeof root.animate !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    // not during the effect that called
    queueMicrotask(end)
    return stop
  }

  page.dataset.intro = ''
  window.addEventListener('keydown', onKey, true)
  root.addEventListener('click', skip)
  const ground = box('intro-ground', root)
  const ids = Object.keys(TITLES)
  // letters, picture and colours are all those of one game
  const chosen = ids[Math.floor(Math.random() * ids.length)]
  const title = TITLES[chosen]
  root.style.setProperty('--accent', GAMES.find((g) => g.id === chosen)!.color)
  const art = new Image()
  art.className = 'intro-art'
  art.src = GAME_ART[chosen]
  const emblem = new Image()
  emblem.className = 'intro-emblem'
  emblem.src = GAME_EMBLEMS[chosen]
  if (voice) {
    said = new Audio(VOICES[chosen])
    said.preload = 'auto'
    said.volume = VOLUME
  }
  const logos = GAMES.filter((g) => !isAddedId(g.id)).map((g) => {
    const img = new Image()
    img.src = GAME_ICONS[g.id]
    return { ...g, img }
  })
  const timeout = new Promise((done) => setTimeout(done, READY))
  const letters = document.fonts?.load(
    `${title.fontStyle ?? ''} ${title.fontWeight} 40px ${title.fontFamily}`,
    'Gacha Hub'
  )
  // Drawing the page for the first time holds everything for a moment: better before than during.
  const drawn = (async () => {
    while (!stopped && !document.querySelector('.shell-main, .startup-error'))
      await new Promise((done) => setTimeout(done, 20))
    let last = performance.now()
    for (let calm = 0; calm < CALM && !stopped;) {
      await new Promise((done) => requestAnimationFrame(done))
      const now = performance.now()
      calm = now - last < 30 ? calm + 1 : 0
      last = now
    }
  })()
  void Promise.race([
    Promise.allSettled([
      drawn,
      letters,
      art.decode(),
      emblem.decode(),
      ...logos.map((l) => l.img.decode())
    ]),
    timeout
  ]).then(() => {
    if (!stopped && !leaving) play()
  })
  return stop

  function play(): void {
    const W = root.clientWidth
    const H = root.clientHeight
    // the whole row of the icons, with some room at its ends, is inside the window
    const size = Math.min(124, W / ((logos.length - 1) * GAP + 1.9))
    const random = numbers(77)
    const look = getComputedStyle(root)
    const [accent, ink] = ['--accent', '--ink'].map(
      (v) => look.getPropertyValue(v).trim() || '#fff'
    )
    const move = (
      e: Element,
      frames: Keyframe[],
      delay: number,
      duration: number,
      easing = OUT,
      fill: FillMode = 'both'
    ): Animation => {
      const a = e.animate(frames, { delay, duration, easing, fill })
      playing.push(a)
      return a
    }

    ground.append(art)
    box('intro-shade', ground)
    // appears in the flash, then keeps coming closer until the end
    move(ground, [{ opacity: 0 }, { opacity: 1 }], 0, 200, 'ease')
    move(art, [{ opacity: 0 }, { opacity: 1 }], HIT - 20, 260, 'ease')
    move(
      art,
      [
        { transform: 'scale(1.3)' },
        { transform: 'scale(1.1)', offset: 0.25, easing: 'linear' },
        { transform: 'scale(1.02)' }
      ],
      HIT - 20,
      END - HIT
    )

    const scene = box('intro-scene', root)
    const behind = document.createElement('canvas')
    scene.append(behind)
    for (const [delay, part] of [
      [0, 1],
      [110, 0.72]
    ]) {
      const d = `${W * 1.7 * part}px`
      const ring = box('intro-ring', scene, { width: d, height: d })
      move(
        ring,
        [
          { transform: 'scale(.03)', opacity: 1 },
          { transform: 'scale(1)', opacity: 0 }
        ],
        HIT + delay,
        900
      )
    }
    move(
      box('intro-flash', scene),
      [
        { opacity: 0, transform: 'scale(.2)' },
        { opacity: 1, transform: 'scale(.8)', offset: 0.14 },
        { opacity: 0, transform: 'scale(1.15)' }
      ],
      HIT - 40,
      760
    )

    // the title and, behind it, the mark of the same game, both around this line
    const titleAt = `calc(50% + ${size * 1.42}px)`
    const tall = Math.min(size * 2.35, H * 0.38) * title.emblem.height
    emblem.style.top = titleAt
    emblem.style.height = `${tall}px`
    emblem.style.translate = `-50% ${(title.emblem.down - 0.5) * 100}%`
    scene.append(emblem)
    move(
      emblem,
      [
        { opacity: 0, transform: 'scale(.35) rotate(-14deg)' },
        { opacity: 1, transform: 'scale(1.06) rotate(1deg)', offset: 0.55 },
        { opacity: 1, transform: 'none' }
      ],
      TITLE - 160,
      720
    )

    const middle = (logos.length - 1) / 2
    const cards = logos.map((g, i) => {
      const o = i - middle
      const x = o * size * GAP
      const y = o * o * size * 0.055 - H * 0.1
      const card = box('intro-card', scene, { '--size': `${size}px`, '--game': g.color })
      const glow = box('intro-glow', card)
      const float = box('intro-float', card)
      const flip = box('intro-flip', float)
      box('intro-face intro-back', flip).innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M12 0c1 8 4 11 12 12-8 1-11 4-12 12-1-8-4-11-12-12 8-1 11-4 12-12z"/></svg>'
      const front = box('intro-face intro-front', flip)
      front.append(g.img)
      const rest = `translate(${x}px,${y}px) rotate(${o * 3}deg) scale(1)`
      move(
        card,
        [
          { transform: `translate(0,0) rotate(${o * 40}deg) scale(.05)`, opacity: 0 },
          { opacity: 1, offset: 0.12 },
          { transform: rest, opacity: 1 }
        ],
        FAN + Math.abs(o) * 45,
        720
      )
      const turn = TURN + i * 75
      move(
        flip,
        [
          { transform: 'rotateY(0) scale(1)' },
          { transform: 'rotateY(100deg) scale(1.24)', offset: 0.45 },
          { transform: 'rotateY(180deg) scale(1)' }
        ],
        turn,
        560,
        'cubic-bezier(.4,0,.2,1)'
      )
      move(
        glow,
        [
          { opacity: 0, transform: 'scale(.4)' },
          { opacity: 0.85, transform: 'scale(1)', offset: 0.35 },
          { opacity: 0.22, transform: 'scale(.9)' }
        ],
        turn + 120,
        800,
        'ease-out'
      )
      move(
        box('intro-sheen', front),
        [{ transform: 'translateX(-110%)' }, { transform: 'translateX(110%)' }],
        GLEAM + i * 55,
        520,
        'ease-in-out'
      )
      move(
        float,
        [
          { transform: 'translateY(0)' },
          { transform: `translateY(${-size * 0.07}px)` },
          { transform: 'translateY(0)' }
        ],
        1750 + i * 90,
        1000,
        'ease-in-out',
        'none'
      )
      return { id: g.id, colour: g.color, card, glow, rest, x, y, turn }
    })

    const name = box('intro-title', scene, { top: titleAt })
    Object.assign(name.style, {
      fontFamily: title.fontFamily,
      fontWeight: String(title.fontWeight),
      fontStyle: title.fontStyle ?? 'normal',
      letterSpacing: title.letterSpacing,
      fontSize: `${Math.min(84, W / 9) * title.scale}px`
    })
    const written = [...(title.upper ? 'GACHA HUB' : 'Gacha Hub')].map((c, i) => {
      const letter = document.createElement('span')
      letter.textContent = c
      name.append(letter)
      move(
        letter,
        [
          { opacity: 0, transform: 'translateY(70%) scale(1.25)', filter: 'blur(12px)' },
          { opacity: 1, transform: 'none', filter: 'blur(0)' }
        ],
        TITLE + i * 38,
        620
      )
      move(
        letter,
        [{ color: ink }, { color: accent, offset: 0.5 }, { color: ink }],
        GLEAM + i * 45,
        420,
        'ease-in-out',
        'none'
      )
      return letter
    })
    // the hit is felt
    move(
      scene,
      [
        { transform: 'none' },
        { transform: 'translate(-9px,6px)', offset: 0.2 },
        { transform: 'translate(7px,-5px)', offset: 0.45 },
        { transform: 'translate(-3px,2px)', offset: 0.7 },
        { transform: 'none' }
      ],
      HIT,
      340,
      'linear'
    )

    /** To the menu of the page below, which by now is there; otherwise they fade where they are. */
    const leave = (): void => {
      if (leaving) return
      const menu = document.querySelector('.sidebar nav')?.getBoundingClientRect()
      cards.forEach(({ id, card, glow, rest, x, y }, i) => {
        const start = i * 38
        const at = (place: string): DOMRect | undefined =>
          document.querySelector(`${place} [data-game-icon="${id}"]`)?.getBoundingClientRect()
        // a phone has the menu out of sight, and the game on screen in the bar above
        const bar = at('.top-bar')
        const icon = bar ?? at('.sidebar')
        // in a low window some rows are out of view
        const seen =
          bar ||
          (icon?.width &&
            menu &&
            menu.right > 0 &&
            icon.top >= menu.top &&
            icon.bottom <= menu.bottom)
        move(glow, [{ opacity: 0.22 }, { opacity: 0 }], start, 250, 'linear', 'forwards')
        if (!icon || !seen) {
          move(card, [{ opacity: 1 }, { opacity: 0 }], start, 350, 'ease', 'forwards')
          return
        }
        const toX = icon.left + icon.width / 2 - W / 2
        const toY = icon.top + icon.height / 2 - H / 2
        const scale = icon.width / size
        move(
          card,
          [
            { transform: rest },
            {
              transform: `translate(${x * 0.62 + toX * 0.3}px,${y - H * 0.13}px) rotate(-6deg) scale(${0.55 + scale * 0.45})`,
              offset: 0.42
            },
            { transform: `translate(${toX}px,${toY}px) rotate(0deg) scale(${scale})` }
          ],
          start,
          640,
          IN_OUT,
          'forwards'
        )
        const place = `translate(${toX}px,${toY}px)`
        move(
          box('intro-ping', scene, {
            width: `${icon.width}px`,
            height: `${icon.height}px`,
            '--game': cards[i].colour
          }),
          [
            { transform: `${place} scale(.9)`, opacity: 1 },
            { transform: `${place} scale(1.9)`, opacity: 0 }
          ],
          start + 610,
          260,
          OUT,
          'none'
        )
      })
      move(
        emblem,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'scale(1.25)' }
        ],
        0,
        300,
        'ease-in',
        'forwards'
      )
      written.forEach((letter, i) =>
        move(
          letter,
          [
            { opacity: 1, transform: 'none', filter: 'blur(0)' },
            { opacity: 0, transform: 'translateY(-45%)', filter: 'blur(8px)' }
          ],
          i * 14,
          260,
          'ease-in',
          'forwards'
        )
      )
      move(ground, [{ opacity: 1 }, { opacity: 0 }], 150, 450, 'ease', 'forwards')
      const main = document.querySelector('.shell-main')
      if (main)
        move(
          main,
          [
            { opacity: 0, transform: 'translateY(22px) scale(.985)' },
            { opacity: 1, transform: 'none' }
          ],
          200,
          620,
          OUT,
          'backwards'
        )
    }

    // Sparks, streaks and dust: each place follows from the time alone, so a busy moment skips and does not slow down.
    const near = document.createElement('canvas')
    scene.append(near)
    const dpr = Math.min(2, window.devicePixelRatio)
    const [far, close] = [behind, near].map((c) => {
      c.width = W * dpr
      c.height = H * dpr
      const pen = c.getContext('2d')!
      pen.scale(dpr, dpr)
      pen.lineCap = 'round'
      return pen
    })
    const [cx, cy, reach] = [W / 2, H / 2, Math.hypot(W, H) / 2]
    const line = (
      pen: CanvasRenderingContext2D,
      x1: number,
      y1: number,
      x2: number,
      y2: number
    ): void => {
      pen.beginPath()
      pen.moveTo(x1, y1)
      pen.lineTo(x2, y2)
      pen.stroke()
    }
    const streaks = Array.from({ length: 120 }, () => ({
      angle: random() * TURN_AROUND,
      from: 0.25 + random() * 0.9,
      start: random() * 210,
      width: 0.6 + random() * 1.6,
      colour: random() < 0.55 ? accent : ink
    }))
    const sparks: Particle[] = [
      ...Array.from({ length: 130 }, () => ({
        x: 0,
        y: 0,
        far: reach * 1.15 * (0.12 + random() ** 2 * 0.75),
        angle: random() * TURN_AROUND,
        start: HIT,
        life: 600 + random() * 900,
        width: 0.8 + random() * 2.2,
        colour: random() < 0.6 ? accent : ink
      })),
      ...cards.flatMap(({ x, y, colour, turn }) =>
        Array.from({ length: 16 }, () => ({
          x,
          y,
          far: size * 1.35 * (0.35 + random() * 0.5),
          angle: random() * TURN_AROUND,
          start: turn + 230,
          life: 380 + random() * 380,
          width: 0.8 + random() * 1.6,
          colour
        }))
      )
    ]
    const dust = Array.from({ length: 55 }, () => ({
      x: random() * W,
      y: random() * H,
      r: 0.4 + random() * 1.2,
      phase: random() * TURN_AROUND,
      speed: 0.2 + random() * 0.8
    }))

    const draw = (t: number): void => {
      far.clearRect(0, 0, W, H)
      close.clearRect(0, 0, W, H)
      const shown = Math.min(1, t / 300) * Math.max(0, 1 - (t - LEAVE) / 500)
      far.fillStyle = ink
      for (const d of dust) {
        far.globalAlpha = shown * (0.25 + 0.25 * Math.sin(d.phase + t / 500))
        far.beginPath()
        far.arc(d.x, (d.y - t * 0.012 * d.speed + H) % H, d.r, 0, TURN_AROUND)
        far.fill()
      }
      for (const s of streaks) {
        const u = (t - s.start) / (HIT - s.start)
        if (u <= 0 || u >= 1) continue
        const gone = u ** 2.6
        const head = reach * s.from * (1 - gone) + 4
        const tail = head + reach * 0.64 * gone * (1 - gone) + 3
        const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)]
        far.globalAlpha = Math.min(1, u * 3) * 0.8
        far.strokeStyle = s.colour
        far.lineWidth = s.width
        line(far, cx + cos * head, cy + sin * head, cx + cos * tail, cy + sin * tail)
      }
      if (t < HIT) {
        const u = (t / HIT) ** 2.2
        const [x, y] = [W * 1.08 * (1 - u) + cx * u, -H * 0.1 * (1 - u) + cy * u]
        const angle = Math.atan2(cy + H * 0.1, cx - W * 1.08)
        const length = 60 + reach * 1.4 * u * (1 - u)
        // the tail, thinner and fainter piece by piece
        const pieces = 24
        for (let i = pieces; i > 0; i--) {
          const at = (k: number): [number, number] => [
            x - (Math.cos(angle) * length * k) / pieces,
            y - (Math.sin(angle) * length * k) / pieces
          ]
          close.globalAlpha = (1 - (i - 1) / pieces) ** 1.6
          close.strokeStyle = i < 5 ? ink : accent
          close.lineWidth = 5 * (1 - (i - 1) / pieces) + 0.5
          line(close, ...at(i), ...at(i - 1))
        }
        close.globalAlpha = 1
        close.fillStyle = ink
        close.beginPath()
        close.arc(x, y, 5, 0, TURN_AROUND)
        close.fill()
      }
      for (const p of sparks) {
        const u = (t - p.start) / p.life
        if (u <= 0 || u >= 1) continue
        const at = (v: number): [number, number] => {
          const d = p.far * (1 - (1 - Math.max(0, v)) ** 4)
          return [cx + p.x + Math.cos(p.angle) * d, cy + p.y + Math.sin(p.angle) * d + 18 * v * v]
        }
        close.globalAlpha = (1 - u) ** 1.3
        close.strokeStyle = p.colour
        close.lineWidth = p.width * (1 - u * 0.6)
        line(close, ...at(u - 0.05), ...at(u))
      }
    }
    // stands still while the window cannot be seen, like the rest
    const clock = move(near, [{ opacity: 1 }, { opacity: 1 }], 0, END, 'linear')
    let left = false
    let spoken = false
    const tick = (): void => {
      const t = Number(clock.currentTime ?? 0)
      draw(t)
      if (t >= SAY && !spoken) {
        spoken = true
        // without a sound card it stays silent
        void said?.play().catch(() => undefined)
      }
      if (t >= LEAVE && !left) {
        left = true
        leave()
      }
      if (t < END) frame = requestAnimationFrame(tick)
      else end()
    }
    tick()
  }
}
