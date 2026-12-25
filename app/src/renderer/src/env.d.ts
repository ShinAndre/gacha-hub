/// <reference types="vite/client" />

interface Window {
  /** Only in the Android app (src/phone/page.ts). */
  phone?: {
    /** the person's own music goes on with the app in the background; null when it stops */
    keepPlaying: (title: string | null) => void
    /** the Back of the phone; true when the page has gone back. The app puts its own here. */
    back: () => boolean
    /** Pause in the notification. The player puts its own here. */
    pause: () => void
  }
}
