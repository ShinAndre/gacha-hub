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

## Build

```bash
npm run build:win      # dist/Gacha Hub.exe, one portable file; unpacks at each start, about 2 s
npm run build:unpack   # dist/win-unpacked, a folder that opens in about a quarter of a second
npm run icon           # draws build/icon.ico again
```

## Where things are kept

- Settings, saved data and pictures: `%APPDATA%\gacha-hub`. The first start copies them from `%APPDATA%\app`, the folder
  of earlier versions, and leaves that one as it is.
- Your own music: `GachaHub` in the Windows Music folder, or the folder chosen in the settings.
