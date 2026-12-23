/** Logos of the games of the app, by id: files of the app, so that they are there from the first moment. */
export const GAME_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../assets/games/*.webp', { eager: true, import: 'default' })
  ).map(([path, url]) => [path.split('/').at(-1)!.replace('.webp', ''), url])
)
