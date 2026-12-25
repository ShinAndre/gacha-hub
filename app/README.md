# Gacha Hub

A Windows program that shows tier lists, characters, builds, guides and codes of seven gacha games in one window, with their
music: Honkai Star Rail, Zenless Zone Zero, Arknights, Arknights: Endfield, Limbus Company, Silver Palace and Chaos Zero
Nightmare.

Other gachas can be added in the app: Settings, Games, "Add a game". What they get depends on what gacha.gg and Game8 have
about them; the preview says it before anything is added.

For personal use only. It is never published or distributed: names, pictures and data belong to their owners.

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

## Where things are kept

- Installed: in `user-data`, as above. The first start copies what earlier versions saved in `%APPDATA%\gacha-hub`, or in
  `%APPDATA%\app` when that is not there, and leaves those folders as they are. Settings, data and pictures come from the
  same folder; only when the copy from `app` to `gacha-hub` had not reached the settings are they taken from `app`. With
  the earlier version open it asks to close it first.
- `npm run dev`, or the program outside that layout: `%APPDATA%\gacha-hub`.
- Your own music: `GachaHub` in the Windows Music folder, or the folder chosen in the settings.
