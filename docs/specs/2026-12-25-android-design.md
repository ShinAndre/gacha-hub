# Gacha Hub for Android

Approved on 25 December 2026. For personal use: an APK installed by hand, never published anywhere.

## Goals

- The same app on a phone, working on its own, also with the computer switched off: games, themes, guides, builds, codes,
  music, voice at the start.
- One project: the pages (`src/renderer`), the sources (`src/main`) and the data (`src/shared`) are those of the Windows app.
- Owned characters, account and settings move between the two with a file. No account, no server, no credentials.

Not goals: a store release, iOS, music of YouTube with the screen off (YouTube does not allow it).

## Approaches

1. **The same code inside an Android app** (chosen): one project, changes are made once.
2. The phone shows what the computer serves: quick, but useless with the computer off.
3. An app written again for Android: the smoothest, and every change would be made twice.

Capacitor was the first idea for the shell of 1. What it would have given is a small part of what is needed (requests without
the limits of a page, pictures kept on disk, folder of the music, service for the playback), so the shell is a plain Android
activity with a WebView and no library at all. It is built with the tools of the SDK only, in a few seconds.

## Parts

- `android/java`: the shell. It answers every request of the page to `https://com.gachahub.phone`: the files of the app, and
  `/_net` (requests to the sources), `/_file` (saved data), `/_img` (pictures, downloaded when they are looked at and kept),
  `/_clip` (animations of skills, never kept), `/_music` (the folder chosen by the person).
- `src/phone/engine.ts`: `createHandlers` of the Windows app in a worker, so reading a page never holds up the screen.
  `src/phone/node` stands in for the few parts of Node it uses, `src/phone/main` for three of its files that are about Windows.
- `src/phone/page.ts`: gives the pages the `window.hub` they expect, then starts them.
- `src/renderer/src/components/narrow.css`, with `useNarrow.ts` and `TopBar.tsx`: the pages on a narrow screen. The games are
  in a drawer, the video of YouTube is above the player. A tablet has the layout of Windows.

## Differences from Windows

- Pictures are downloaded when they are looked at, not all in advance: they are about 1 GB.
- The scene follows the tilt of the phone instead of the mouse.
- With the app in the background music of YouTube stops; the person's own files go on, with a notification.
- The address of the page is the identifier of the app, which is what YouTube asks an embedded player to send.
