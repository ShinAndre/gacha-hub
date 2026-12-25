/**
 * The animations of Saigo No Dante: a `layers.json` says how to play a silent video whose frames hold the brightness of
 * the picture and its two colours one under the other, and which sounds to add. A browser cannot show such a video as it
 * is: WebGL puts the three back together.
 */
export interface LayeredSound {
  /** seconds from the start of the video */
  start: number
  /** one of them, at random */
  files: string[]
  /** loudness of the left and of the right from each second of the video on */
  mix: [at: number, left: number, right: number][]
}
export interface LayeredClip {
  video: string
  width: number
  height: number
  sounds: LayeredSound[]
}

const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

/** Only what the player can play: planes of the same size, one under the other, with nothing on top. */
export function readLayers(json: unknown, address: string): LayeredClip {
  const { fps, tile, video, basePlanes, layers, sounds } = (json ?? {}) as Record<
    string,
    // checked below
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any
  >
  const { w, h } = tile ?? {}
  const stacked = ['y', 'cb', 'cr'].every((plane, i) => {
    const p = basePlanes?.[plane]
    return p?.x === 0 && p.y === i * h && p.w === w && p.h === h
  })
  if (
    ![fps, w, h].every((n) => isNumber(n) && n > 0) ||
    !stacked ||
    video?.w !== w ||
    video.h !== 3 * h ||
    typeof video.file !== 'string' ||
    layers?.length
  )
    throw new Error('this animation is made in another way')
  // the video is next to the file, the sounds are at the root
  const own = new URL(video.file, address)
  if (own.origin !== new URL(address).origin) throw new Error('the video is somewhere else')
  return {
    video: own.href,
    width: w,
    height: h,
    sounds: (Array.isArray(sounds) ? sounds : []).flatMap((s): LayeredSound[] => {
      if (!isNumber(s?.start) || !Array.isArray(s.files) || !Array.isArray(s.mix)) return []
      const files = s.files
        .filter((f: unknown) => typeof f === 'string' && /^[\w./-]+$/.test(f))
        .map((f: string) => new URL(f, new URL('/', address)).href)
        .filter((f: string) => new URL(f).origin === own.origin)
      const mix = s.mix
        .filter((m: unknown) => Array.isArray(m) && m.length === 3 && m.every(isNumber))
        .map(([frame, left, right]: number[]) => [frame / fps, left, right])
      return files.length && mix.length ? [{ start: s.start, files, mix }] : []
    })
  }
}

const VERTEX = `
attribute vec2 at;
varying vec2 uv;
void main() {
  uv = vec2(at.x * 0.5 + 0.5, 0.5 - at.y * 0.5);
  gl_Position = vec4(at, 0.0, 1.0);
}`
// Rec. 709. Half a line is left out at the edges of each part, where the next one would show through.
const FRAGMENT = `
precision highp float;
uniform sampler2D frame;
uniform float line;
varying vec2 uv;
float part(float n) {
  return texture2D(frame, vec2(uv.x, (n + clamp(uv.y, line, 1.0 - line)) / 3.0)).g;
}
void main() {
  float y = part(0.0);
  float cb = part(1.0) - 0.5;
  float cr = part(2.0) - 0.5;
  gl_FragColor = vec4(
    clamp(vec3(y + 1.5748 * cr, y - 0.1873 * cb - 0.4681 * cr, y + 1.8556 * cb), 0.0, 1.0),
    1.0
  );
}`

/** Draws the frames of the video on the canvas. Throws where there is no WebGL. */
export function layeredPainter(
  canvas: HTMLCanvasElement,
  clip: LayeredClip
): (frame: HTMLVideoElement) => void {
  const gl = canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: true })
  if (!gl) throw new Error('no WebGL')
  canvas.width = clip.width
  canvas.height = clip.height
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT]
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('WebGL cannot draw it')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'at')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  gl.uniform1f(gl.getUniformLocation(program, 'line'), 0.5 / clip.height)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const [what, how] of [
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR]
  ])
    gl.texParameteri(gl.TEXTURE_2D, what, how)
  gl.viewport(0, 0, clip.width, clip.height)
  return (frame) => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, frame)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

/** Sounds that could not be downloaded are left out: the animation is good without them. */
export async function loadSounds(
  audio: BaseAudioContext,
  sounds: LayeredSound[],
  signal: AbortSignal,
  pick: (files: string[]) => string = (files) => files[Math.floor(Math.random() * files.length)]
): Promise<{ sound: LayeredSound; buffer: AudioBuffer }[]> {
  // the same sound is often heard more than once
  const loading = new Map<string, Promise<AudioBuffer | null>>()
  const load = (url: string): Promise<AudioBuffer | null> => {
    const known = loading.get(url)
    if (known) return known
    const next = fetch(url, { signal })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => audio.decodeAudioData(b))
      .catch(() => null)
    loading.set(url, next)
    return next
  }
  const all = await Promise.all(
    sounds.map(async (sound) => ({ sound, buffer: await load(pick(sound.files)) }))
  )
  return all.flatMap(({ sound, buffer }) => (buffer ? [{ sound, buffer }] : []))
}

/** Plays the sounds from this second of the video on. Returns what stops them. */
export function startSounds(
  audio: AudioContext,
  loaded: { sound: LayeredSound; buffer: AudioBuffer }[],
  from: number
): () => void {
  const now = audio.currentTime
  const playing = loaded.flatMap(({ sound, buffer }) => {
    const late = Math.max(0, from - sound.start)
    if (late >= buffer.duration) return []
    const source = audio.createBufferSource()
    source.buffer = buffer
    const sides = audio.createChannelSplitter(2)
    const both = audio.createChannelMerger(2)
    source.connect(sides)
    for (const side of [0, 1] as const) {
      const gain = audio.createGain()
      const before = sound.mix.findLast(([at]) => at <= from) ?? sound.mix[0]
      gain.gain.setValueAtTime(before[side + 1], now)
      for (const step of sound.mix)
        if (step[0] > from) gain.gain.linearRampToValueAtTime(step[side + 1], now + step[0] - from)
      sides.connect(gain, buffer.numberOfChannels > 1 ? side : 0)
      gain.connect(both, 0, side)
    }
    both.connect(audio.destination)
    source.start(now + Math.max(0, sound.start - from), late)
    return [{ source, both }]
  })
  return () => {
    for (const { source, both } of playing) {
      source.stop()
      both.disconnect()
    }
  }
}
