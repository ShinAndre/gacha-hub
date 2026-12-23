/** The files of a folder by the id they are named after. */
const byId = (files: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([path, url]) => [
      path
        .split('/')
        .at(-1)!
        .replace(/\.\w+$/, ''),
      url
    ])
  )

/** Logos of the games of the app, by id: files of the app, so that they are there from the first moment. */
export const GAME_ICONS = byId(
  import.meta.glob<string>('../assets/games/*.webp', { eager: true, import: 'default' })
)
/** An official illustration of each of them, for the animation of the start. */
export const GAME_ART = byId(
  import.meta.glob<string>('../assets/intro/*.{webp,jpg}', { eager: true, import: 'default' })
)
/** The mark in the logo of each of them, without its words. */
export const GAME_EMBLEMS = byId(
  import.meta.glob<string>('../assets/emblems/*.webp', { eager: true, import: 'default' })
)
/** A voice saying "Gacha Hub" for each of them. */
export const VOICES = byId(
  import.meta.glob<string>('../assets/voices/*.wav', { eager: true, import: 'default' })
)
/** Covers for added games that have a poor one on gacha.gg. */
export const GAME_COVERS = byId(
  import.meta.glob<string>('../assets/covers/*.jpg', { eager: true, import: 'default' })
)
