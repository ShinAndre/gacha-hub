# Gacha Hub

A Windows program that shows tier lists, characters, builds and codes of seven gacha games in one window, with their
music: Honkai Star Rail, Zenless Zone Zero, Arknights, Arknights: Endfield, Browndust 2, Silver Palace and Chaos Zero
Nightmare.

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
move, make a new shortcut to `app\Gacha Hub.exe`.

Other commands: `npm run build:win` only builds, in `dist/win-unpacked`; `npm run icon` draws `build/icon.ico` again.

## Where things are kept

- Installed: in `user-data`, as above. The first start copies what earlier versions saved in `%APPDATA%\gacha-hub`, or in
  `%APPDATA%\app` when that is not there, and leaves those folders as they are.
- `npm run dev`, or the program outside that layout: `%APPDATA%\gacha-hub`.
- Your own music: `GachaHub` in the Windows Music folder, or the folder chosen in the settings.
