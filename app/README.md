# Gacha Hub

A Windows program that shows tier lists, characters, builds, guides and codes of ten gacha games in one window, with their
music: Honkai Star Rail, Zenless Zone Zero, Arknights, Arknights: Endfield, Limbus Company, Silver Palace, Chaos Zero
Nightmare, Wuthering Waves, OUTERPLANE, Fate/Grand Order.

Other gachas can be added in the app: Settings, Games, "Add a game". What they get depends on what gacha.gg and Game8 have
about them; the preview says it before anything is added.

Every game but Silver Palace also has a tier list the app calculates by itself, "Gacha Hub (experimental)", from the
numbers in the game files: each character is judged in its own role, with the same investment for everybody. How each one
is played is written by hand in `src/main/providers/ranking`: a new character needs a line there, and the `version`
of the game in `src/main/providers/ranking/calculations.ts` goes up when the calculation changes. Published lists are only compared
with it, they never enter the score.

"Banners" shows what comes next, what runs now and who has been announced. Days come from gacha.gg, announcements from the
games themselves (HoYoLAB, Steam news), and what others expect from Game8, always marked as such. The app sorts them by
date (`src/shared/banners.ts`).

An unofficial fan project, not for profit and not connected to the publishers of the games. Names, logos, pictures, voices
and data belong to their owners; the source is public, the built program is not distributed.

## Run

```bash
npm install
npm run dev
```

`npm test`, `npm run typecheck` and `npm run lint` check the code.

## Install and update

```bash
npm run install:local   # builds, puts the program in "Gacha Hub" beside "app", makes the desktop shortcut
```

Close Gacha Hub first: the script does nothing while it is running. The folder it makes holds everything:

- `Gacha Hub\app`: the program, replaced by each update.
- `Gacha Hub\user-data`: settings, saved data and pictures, never touched by an update.

The whole `Gacha Hub` folder can be moved, to another disk too; the two folders inside must stay side by side. After a
move, tell the next update where it is; this also puts the shortcut right:

```bash
npm run install:local -- --target="D:\Gacha Hub"
```

- The script stops, and changes nothing, when it finds folders it did not make, a missing `user-data`, or a shortcut
  "Gacha Hub" to another program. The message says what to do.
- From a git worktree it installs only with `--target=`: a worktree is deleted later, with everything in it.
- `git clean -fdx` in the main folder deletes `Gacha Hub` too, settings included: git ignores that folder. Add
  `-e "Gacha Hub"` to keep it.

Other commands: `npm run build:win` only builds, in `dist/win-unpacked`; `npm run icon` draws `build/icon.ico` again.

## On an Android phone

```bash
npm run build:apk   # makes out/gacha-hub.apk
```

The same app, working on its own, for Android 10 or later. Copy the file to the phone, open it there and allow the app that
opens it to install unknown apps. A newer file installs over the older one and keeps the data.

- Owned characters and settings: Settings, "Another device", "Save to a file" on one side and "Open a file" on the other.
  Opening a file replaces those of the device it is opened on, except the volume and the folder of the music.
- Pictures are downloaded when they are looked at, not all in advance.
- With the app in the background music of YouTube waits; the files of the music folder go on.
- It is built with the Java JDK and the Android SDK in `../android-tools`, which git ignores. `android-tools\key` holds the
  key that signs the app: without it the app has to be removed from the phone, with its data, before a new version.
- `npm run build:apk -- --debug` makes one for the emulator that Chrome can look into.

## Where things are kept

- Installed: in `user-data`, as above. The first start copies what earlier versions saved in `%APPDATA%\gacha-hub`, or in
  `%APPDATA%\app` when that is not there, and leaves those folders as they are. Settings, data and pictures come from the
  same folder; only when the copy from `app` to `gacha-hub` had not reached the settings are they taken from `app`. With
  the earlier version open it asks to close it first.
- `npm run dev`, or the program outside that layout: `%APPDATA%\gacha-hub`.
- Your own music: `GachaHub` in the Windows Music folder, or the folder chosen in the settings.
