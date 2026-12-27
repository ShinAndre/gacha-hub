# Gacha Hub: design document

> **Language (user rule, 2026-12-22):** the app and everything in this repository is written in English only. This overrides any mention of Italian copy below. New theme ids are English: `astral` (Astrale), `jade` (Giada), `ruby` (Rubino).

Date: 2026-12-15. Status: awaiting approval.

## 1. Intent

A program for Windows PCs, for personal use only, that brings together in one place everything needed for 7 gacha games:

- Honkai Star Rail (HSR)
- Zenless Zone Zero (ZZZ)
- Arknights (AK)
- Arknights: Endfield (EF)
- Limbus Company (LC), in place of Browndust 2 since 25 December 2026: see the end
- Silver Palace (SP)
- Chaos Zero Nightmare (CZN)

For each game the app shows tier lists, builds, teams and guides of the characters, the codes to redeem (only if active) and the characters of the user's own account.

The central requirement is that the data is always "live": every time it opens, the app downloads everything again from the sources. It must never show old data without saying so.

## 2. Goals, non-goals, anti-goals

**Goals**

- At every start, refresh all the sources of all the games. The open game first, the others in the background.
- Use the official images of the characters (icons, portraits, splash art) throughout the interface.
- HSR and ZZZ accounts by UID: showcase characters with full equipment (weapon or light cone, relics or discs with main and secondary stats, active sets, final stats, traces or skills).
- Owned characters marked by hand for all games. For HSR and ZZZ, those read from the showcase are added automatically.
- Recommended teams with the indication "you can build it" or "you are missing X, Y".
- 3 selectable visual themes: Cinematic, Collection, Tactical.

**Non-goals**

- A phone version, or publishing for others.
- HoYoLAB login, passwords or cookies. Explicit decision of the user: no credentials.
- Paid services, API keys or Claude inside the app.
- Automatic redemption of codes: the app copies the code and opens the official page.

**Anti-goals** (the app fails even if it "works")

- Showing old data as if it were fresh. Every block of data states its source and date. If a source does not answer, a notice appears together with the saved copy and its date.
- Making up or "merging" tier lists and builds. Every tier list belongs to one source, and if the sources disagree this is shown.
- Showing partial data from a broken site reader. If the data read does not pass the shape check, the source counts as "unavailable".
- Showing expired codes as active without pointing it out.

## 3. Constraints

- Windows desktop only, a single user, non-commercial personal use.
- Only free, public sources. The official images are used only locally, for private use.
- Community sites change their layout: every site reader must be isolated, tested on saved sample pages and easy to repair.
- Respect for the sources: at most one download per source per start (plus the "refresh" button), a recognisable User-Agent, no massive parallel downloads towards the same site.

## 4. Approaches considered

| Approach | Pros | Cons | Outcome |
|---|---|---|---|
| A. Installable web app + free server (Cloudflare) | Phone and PC | A server to maintain, CORS blocks to work around | Discarded: the user only uses the PC |
| B. Content looked up by Claude at every start | Covers every game | Paid, slow, can be wrong | Discarded: no paid services |
| C. Desktop program (Electron) that downloads everything directly | No server, no CORS, local cache, offline | PC only | **Chosen** |

## 5. Architecture

- **Electron + React + TypeScript**, built with electron-vite. Final package: one `.exe` for Windows (electron-builder).
- **Main process (main):** makes all the downloads, through "providers". Each provider:
  - reads one source, for example "HSR tier list from Prydwen";
  - returns data in a common format;
  - validates it with zod.
- **Local cache** in the app's data folder:
  - one JSON file per provider, with `fetchedAt` and `sourceUrl`;
  - the images saved to disk at the first download and served through an internal protocol (`img://`), so the app stays fast and also works offline. At start all the missing images are downloaded in the background, including the large portraits (decision of the user).
- **Interface (renderer):** receives the data from the main process through typed IPC. It never makes network requests itself.
- **State of each source:**
  - `fresh`: downloaded in this start;
  - `saved`: earlier copy, with its date;
  - `error`: no copy available.
  The interface always shows this state.
- **Personal data** (UID, owned characters, chosen theme): in a local settings file. Never sent elsewhere, except the UID to Mihomo and Enka.

### Provider interface (indicative)

```ts
interface Provider<T> {
  id: string;            // "hsr.tier.prydwen"
  game: GameId;          // "hsr" | "zzz" | "ak" | "ef" | "lc" | "sp" | "czn"
  kind: "characters" | "tier" | "build" | "codes" | "account";
  sourceUrl: string;
  fetch(ctx: FetchCtx): Promise<T>; // throws an error if the data does not pass the schema
}
```

## 6. Sources per game

Situation verified on 2026-12-15. The entries marked "to be verified" are chosen by whoever builds the app, with this rule: a free source, updated in 2026, that can be read in a stable way.

| Game | Characters and images | Tier list | Builds, teams, guides | Codes | Account |
|---|---|---|---|---|---|
| HSR | StarRailRes (GitHub, Mar-7th): `index_new/en/*.json`, `icon/`, `image/` | Prydwen | Prydwen | hoyo-codes (`hoyo-codes.seria.moe/codes?game=hkrpg`) | UID through Mihomo (`api.mihomo.me/sr_info_parsed/{uid}`) |
| ZZZ | Enka store (`EnkaNetwork/API-docs/store/zzz/*.json`), images from `enka.network/ui/zzz/` | Prydwen | Prydwen | hoyo-codes (`game=nap`) | UID through Enka (`enka.network/api/zzz/uid/{uid}`) + Enka store for decoding |
| AK | ArknightsGameData (GitHub, Kengxxiao) + Aceship images (`Arknight-Images`) | to be verified | to be verified | to be verified (codes are rare) | manual |
| EF | endfield.wiki.gg (MediaWiki API, `*_icon.png`) | Prydwen (`/arknights-endfield`), to be verified | Prydwen, to be verified | to be verified | manual |
| LC | gacha.gg | gacha.gg | gacha.gg and Limbus Company Tools | gacha.gg + PocketGamer, compared | manual |
| SP | Icy Veins (`static.icy-veins.com/images/silver-palace/characters/busts/*.webp`) | Icy Veins, Prydwen | Icy Veins, Prydwen | Icy Veins (codes page) | manual |
| CZN | Prydwen (`cdn.prydwen.gg/images/chaos/characters/{name}_icon.webp`, `_card.webp`, `_full.webp`) | Prydwen | Prydwen | Destructoid + PocketGamer, compared | manual |
| WW | gacha.gg, Game8 | Game8, gacha.gg, PocketGamer | Game8 | Game8 + gacha.gg | manual |

Already verified with the prototype: StarRailRes, Enka (ZZZ images and API), Aceship, endfield.wiki.gg, DotGG, Icy Veins (images), Prydwen's CZN images, hoyo-codes and Mihomo (with a real UID).

Prydwen blocks its internal data files on purpose (`/page-data/...` answers 410). It must be read from the visible pages, and this choice must be respected: no attempts to work around it.

## 7. Data rules

- **Tier list:** one tab per source. Where it exists, also the "Compare" view, which puts the sources side by side and points out the differences. The filter by mode (endgame, story, etc.) appears only if the source distinguishes it.
- **Builds and guides:** the app extracts the structured parts (weapon, sets, stats, skill priority, teams) and a short summary. The full guide opens with the link to the source. No made-up text: if a field is missing, the app writes "not listed by the source".
- **Codes:**
  - A code is "active" if at least one source reports it as active.
  - If the sources disagree, it is shown as "uncertain" with the details.
  - Every code states its rewards and when it was last seen.
  - HSR and ZZZ codes have the Redeem button, which opens the official page (`hsr.hoyoverse.com/gift?code=`, `zenless.hoyoverse.com/redemption?code=`).
  - Codes that also appear in the "expired" lists of other sources must be marked as uncertain. In the prototype hoyo-codes reported STARRAILGIFT as active too.
  - If there are no active codes, the app writes "No active codes".
- **Ownership:** the union of those marked by hand and those read from the showcase. Those read from the showcase are updated at every link.
- **Final stats** (HSR): sum of Mihomo's attributes and additions. They must be shown as they arrive, without recalculations of our own.
- **Final stats** (ZZZ): Enka does not provide them already calculated. The first version shows W-Engine, discs (main and secondary stats), sets and skill levels, without final stats. My choice.
- **Matching names between sources:** each game has a reference list of characters, taken from the "characters" source. The other sources are matched through the normalised name (lower case, without accents and without punctuation) plus a small alias table per game. A character that cannot be matched is shown anyway, with the name and image of its source, and recorded in the log.
- **Tests:** every provider has tests on a sample page or response saved in `fixtures/`. When a site changes, the fixture is updated and the reader repaired.

## 8. Screens

- **Sidebar:** the 8 games, the time of the last refresh and the state of the sources (for example "1 source offline").
- **Tabs per game:**
  - **Tier list:** per source or compared. Owned characters are in colour, the others in grey.
  - **Characters:** grid with search. A character's page contains portrait, data, recommended build, teams with "you can build it", guide and link to the source, and the "mark as owned" button.
  - **Codes:** list with Copy and Redeem buttons.
  - **Account:** UID and showcase with full equipment (HSR, ZZZ), or manual ownership (the other games). The equipment page also shows the comparison with the recommended build.
- **Settings:** theme, UID per game, turning single sources on or off, "refresh everything" button, cache folder with a "clear" button.

## 9. Themes

There are 3, selectable from Settings and saved between one start and the next. The visual reference is the pages in `prototype/styles/`.

| Theme | Character | Fonts | Distinctive traits |
|---|---|---|---|
| Cinematic | Dark, the character as protagonist | Saira Condensed + Saira | Full-height portrait, background tinted with the element's colour, transparent panels |
| Collection | Light, for collectors | Unbounded + Manrope | 3:4 cards with a border by rarity (gold 5★, purple 4★), fixed details panel |
| Tactical | Industrial, dense | Chakra Petch + IBM Plex Sans | Concrete and yellow, frames with cut corners, stats as bars |

Structure (my choice): data and logic are single and shared. Each theme provides its own tokens (colours, fonts, radii) and its own versions of 3 key screens:
- character and equipment page;
- character grid;
- tier list.

Codes, Settings and the minor parts use common components styled with the theme's tokens. This way the 3 themes stay truly different without tripling everything. The fonts are included in the app, not downloaded from Google Fonts.

## 9b. OST music player (added on 2026-12-15)

Background music with the OSTs of the open game. Decisions of the user:
- Two sources. **Local:** one folder per game with the user's audio files; it takes precedence if it contains files. **YouTube:** otherwise only playlists of the studios' **official** channels are used, never unofficial uploads.
- Approved look (preview of 2026-12-15): Cinematic = capsule bar floating at the bottom; Collection = "record" card at the bottom of the sidebar; Tactical = radio module in the top bar with channel and notched meter.
- Controls: play/pause, previous, next, volume. The music continues when the page changes; when the game changes it moves to that game's playlist.
- The YouTube player is a declared exception to the rule "the renderer makes no network requests": a hidden `youtube-nocookie.com` iframe, allowed only in the CSP.
- No character animations: the user ruled them out. (The animations of the skills came later: see the end.)

**Update (user decision, 2026-12-22), overrides the points above where they differ:**

- Both sources are available and the user picks one per game in the player: **Local** or **YouTube**. Default until they pick: Local when the folder has files, otherwise YouTube.
- When YouTube plays, its video is visible in the player (at least 200x200 px), because YouTube does not allow hidden players. With local files there is no video box. Collapsing the player never stops the music: with YouTube only the controls fold, and the video stays visible at that size.
- All six themes get a player skin; Astral, Jade and Ruby follow their own visual language.
- Silver Palace has no official music playlist, so it only offers local files.

## 9c. Additional dark themes (approved on 2026-12-17)

Besides the 3 themes, the user approved 3 more dark themes, selectable in the same way:

| Theme | Colours | Fonts | Distinctive traits |
|---|---|---|---|
| Astral | night blue #0B1022, gold #D9B46A, text #E8E4D8, dimmed #8b93ad, cards #121a33 with border #2d3a5e | Marcellus + Nunito Sans | star-chart lines, thin gold borders on the active item, radius 4-6px |
| Jade | ink green #0F1A18, jade #4FBF9A / #7FD1B0, text #E6EDE8, dimmed #86a097, cards #17261f | Shippori Mincho + Zen Kaku Gothic New | jade line under owned characters, radius 2px, active item with a bar on the left |
| Ruby | wine #140B0F, ruby #D2344C, text #F2E9EA, dimmed #a8949a, cards #22121a with border #4a1f2b | Syne + Karla | rarity as diamonds ◆, characters not owned with a dashed border and opacity .55, radius 8px |

Videoteca was discarded by the user. Each dark theme reuses the structure of the 3 screens and has its own skin of the OST player.

## 10. Build order

1. App structure, cache, provider system, source states, settings, 3 themes.
2. Complete HSR: characters, tier list, builds, teams and guides, codes, account with equipment.
3. Complete ZZZ, with disc equipment from Enka.
4. Arknights.
5. Endfield, Browndust 2 (now Limbus Company), Silver Palace, Chaos Zero Nightmare.

Each phase ends with the app working and verified. The sources marked "to be verified" are chosen at the beginning of their game's phase.

## 11. Left to whoever builds it

- The selectors and the reading method of each site, that is HTML or the internal JSON files (Prydwen and similar sites often have them).
- The "to be verified" sources in the table, following the rule in section 6.
- Exact cache format and timeouts. Indicative rule: 15 s per source, 2 attempts.
- How to handle several variants of the same character (forms).

## 12. Choices I made (to be checked)

- Electron with React and TypeScript, instead of Tauri: reading the sites with Node is simpler.
- At every start all the games are refreshed, not only the open one.
- Chaos Zero Nightmare goes into the last phase, together with the other games without an automatic account.
- The themes also change the layout of the 3 key screens, not only the colours.
- No merging of tier lists: one per source, plus the comparison.
- Codes with disagreeing sources are shown as "uncertain", not hidden.

## Animation of the start (23 Dec 2026)

- "The pull", about 4 seconds: a shooting star hits, a card for each game comes out and they turn into the logos, the title is written, the logos fly to their rows of the menu. Colours follow the game chosen for the title (see below).
- It plays at every start over the page, which loads meanwhile; it begins when the page has been drawn (1.2 s at most), or it would stutter. A click or a key ends it. Not played when Windows asks for less motion or when it is off in Settings.
- The title takes at random the letters of one of the games of the app. Files of the games are not used: Oswald (Arknights), Space Grotesk (Endfield), Cinzel Decorative (Silver Palace) and Pretendard (Chaos Zero Nightmare) are free fonts named in the styles of their official sites; Limbus Company gets Bebas Neue, free and close to the tall letters of its logo; Kanit is named by the sites of HoYoverse and goes to Zenless Zone Zero; Honkai Star Rail gets Bahnschrift, the DIN of Windows, as its players say it uses a DIN.
- Behind it an illustration of the same game appears with the hit: files of the app, from gacha.gg (Honkai Star Rail, Zenless Zone Zero, Arknights, Endfield, Limbus Company) and the official sites (Silver Palace, Chaos Zero Nightmare); sparks and gleam have the colour of that game.
- Right behind the title, the mark in the logo of that game without its words, as in "Honkai: Star Rail" with the moon and the train. Honkai Star Rail and Zenless Zone Zero: from the logos on Wikipedia; Silver Palace: the curl between its two words (logo at RPGFan); Arknights: Rhodes Island (Aceship/Arknight-Images); Limbus Company: the train with the clock of the game; Endfield and Chaos Zero Nightmare: drawn again after the marks on their official sites.
- While the title is written a voice says "Gacha Hub" the Japanese way, one for each game: short files made once with VOICEVOX (synthetic voices, never a copy of an actor's), in the calm version the user chose. No character is shown with it. It has a switch of its own in Settings, where the voices are named as their terms ask.
- The menu shows the logo of each game: files of the app for its own, gacha.gg for the added ones.

## Whole figures of OUTERPLANE (23 Dec 2026)

- gacha.gg has the whole figure of 7 characters of OUTERPLANE out of 110, and only the face (122 px) of the others. All of them come from Outerpedia (`added/elsewhere.ts`), matched by the address of the page (its names leave out the title: two are called "Astei"); its robots.txt allows it. The icon stays the face.
- The figures are shown from head to foot, never cut (`data-crop="whole-card"`).
- When Outerpedia does not answer, the figures of the saved roster stay; a character it does not have keeps the picture of gacha.gg.
- Outerpedia also has 22 characters gacha.gg does not: they are added to the roster, with its face as icon. Its element and class are used for the others too, because gacha.gg leaves 34 empty and swaps the two in 2. What gacha.gg has no page for has no build.

## Cover of the game behind its pages (23 Dec 2026)

- `GameCover.tsx`: behind the pages of a game its cover shows through, at 24% in the dark themes and 18% in the light ones, and the quieter texts are a little stronger so as to be read on it; the menu and the player stay as they are.
- The games of the app use the illustration of the start. OUTERPLANE has a file of the app (background of its Steam page), because the banner of gacha.gg is an advertisement full of words. The other added games use `<slug>-hero.webp` of gacha.gg, else the banner, blurred for its words; without either, nothing.
- Behind the page of a character there is that character (its large picture, whole: as high as the page, never enlarged to fill it), and the cover of the game only when the picture does not load.
- A character that is not owned is grey, and gets its colours under the mouse or with the focus of the keyboard.

## Animated skills (24 Dec 2026)

- Under the page of a character, in every theme: its skills with icon, name, type and text; picking one plays its animation. Without an animation the text stays.
- Honkai Star Rail and Zenless Zone Zero: HoYoWiki, the official wiki (`skills-hoyowiki.ts`). Its pages answer to anybody; its list of pages answers only to its own site and is not used. The app knows the pages of December 2026 and finds the new characters among the pages numbered after them. A page is read again after 20 hours.
- All the other games, OUTERPLANE and Echocalypse included: videos of YouTube with the skills in use (`skills-youtube.ts`), always played from there, never downloaded, and only when asked; the music is silent meanwhile and goes on after them. Endfield and Chaos Zero Nightmare read the official playlists; those of some players bring the characters to come of these games, Arknights, Silver Palace and OUTERPLANE, only for who has no video yet. The rest was chosen and checked by hand (`skill-videos.json`: by the id of the character, with author, start and end), mostly from players, whose name is shown. When a video can no longer be played the next one of the character starts. A character without a video has no section.
- The animations are GIFs of 5 MB (Star Rail) and 14 MB (Zenless) on average, 12 GB in all. They are played straight from the wiki and never saved: the user prefers a light app, which is always online.

## Categories and resources to max (24 Dec 2026)

**Categories.** Every character is DPS, Tank, Support, Healer or Control, even two of them at once. The list of the
characters has a button for each category with its count (any of those picked), and "Sort by" with Default, Category,
Name and Rarity; by category there is a part for each. They come, in this order, from a table checked by hand for whoever
has a class that does not say it (`shared/roles.ts`: exceptions of Star Rail and Silver Palace, and every identity of Limbus Company, which has no classes), the tier lists
for Endfield, the class of the game, the words of the source for the games added from the app, and the tier lists.
Whoever has none is "Not listed": nothing is guessed.

**Resources to max.** The page of a character has the total from level 1 to the top, what each part takes, and links to
the sources. "Max" is the top level with every skill, trace, mastery, module or potential; weapons and gear that others
can wear are left out. What is paid with copies of the character is shown apart from the total.

| Game | Source | Not counted |
| --- | --- | --- |
| Star Rail | gacha.gg; memosprite and Elation skills, which it leaves out, are added | |
| Zenless Zone Zero | Game8 (names of the materials), Kaption for who is new and not there yet, ONE Esports (levels) | |
| Arknights | gacha.gg; the files of the game (ArknightsGamedata) for who has no costs there | what neither has, told in a note. Raidian takes nothing, being raised by missions |
| Endfield, Silver Palace | planner of gacha.gg; Kaption for an operator of Endfield who is not in it | |
| Limbus Company | written in the app: levels and Upties, equal for every identity of the same rarity (December 2026) | |
| Wuthering Waves | Game8; WutheringWaves_Data (levels) | |
| Chaos Zero Nightmare | gacha.gg, czn-wiki (EXP); potential nodes a page lacks are those of its element, equal for everybody. Units of the levels: 0.3 for each EXP, the rate of the note of the developers of 21 Nov 2025 (216,000 to level 60), used for the last two levels too | |
| OUTERPLANE | Outerpedia: guide, and its file of the EXP | |
| Fate/Grand Order | Atlas Academy | QP to use the EXP cards, levels above the last one (Holy Grails) |
| Echocalypse, Another Eden, other added games | gacha.gg | |

They are asked for when the page is opened and kept for 24 hours (`<game>.costs.<character>`); `COSTS_VERSION` is raised
when the app counts more, so that older copies are read again. The 137
characters of Another Eden whom gacha.gg leaves without a role are in `shared/roles.ts`: 108 from the lists of the Japanese
wiki anothereden.game-info.wiki (kept by hand, updated in December 2026), 29 from their skills. The totals were compared
with the files of the game: equal for all 94 characters of Star Rail, and for the operators of Arknights but for modules
newer than those files.

## Build test (26 Dec 2026)

Star Rail and Fate/Grand Order. Under the page of a character, "Test a build" opens the choice of Light Cone, relics, substats, levels,
traces, Eidolon, enemies and team, with the stats in the menu and in the fight, the damage of each move and that of a
cycle. Two builds, A and B, are compared and saved in the settings (`bench`, by game and character). They begin from the
account when the character is in the showcase, otherwise from the recommended build.

- **Data**: StarRailRes, read when the test is opened and kept for 24 hours (`hsr.bench.<character>`); `BENCH_VERSION` is
  raised when the app reads more. The menu stats were compared with six characters of an account: equal.
- **Bonuses** are read from the sentences of the game (`providers/bench/text.ts`), each shown with its sentence, a switch
  and how many times it counts. They start as at their best; those for another ally start switched off. A sentence that is
  not understood is listed under "Not counted": nothing is guessed.
- **Formula**: multiplier × stat × CRIT × DMG × DEF × RES × DMG taken × 0.9 until the Weakness is broken. Weakness Break is
  counted at level 80 only, and is not in the total.
- **Left out**: Elation DMG, whose formula no reliable source gives, Super Break, which needs the Toughness each hit takes
  away, and True DMG. The result is an estimate for comparing builds, not a simulation of a fight.
- **A cycle** (Star Rail) is the round chosen (turns and uses of each move), for the turns SPD gives in 100 of action value.

**Fate/Grand Order** tests one turn: three cards of the Servant (or of another one, which takes the Extra Attack away), the
Noble Phantasm among them, with the skills used in it.

- **Data**: Atlas Academy, NA server (`providers/bench/fgo.ts`); numbers, no sentence has to be read. Saved apart in the
  settings (`fgoBench`), having other things to choose. `FGO_BENCH_VERSION` is raised when the app reads more.
- **Formula**: that of the documents of Atlas Academy (fgo-docs, damage and NP gain), with class, attribute, first card,
  chains, critical hits and the most each bonus can reach. What a Noble Phantasm gives counts for its own damage only when
  it comes before it, and for the cards after it.
- **Switched off at first**: effects that need a field, a state or stars. Those against a trait count when it is ticked
  among those of the enemy; class and attribute are known already.
- **Not counted**, and listed: effects started by something else (each turn, each attack), what grows by itself, extra
  Overcharge levels, which are chosen by hand. Overkill, class score, command codes and card enhancements are left out.
- Craft Essences: those with an effect that counts, and the bond one of the Servant. Effects of events only are ignored.

## Limbus Company (25 Dec 2026)

It took the place of Browndust 2 among the seven games of the app; Browndust 2 can still be added from Settings, Games.
What the app had saved about Browndust 2 is left on the disk and no longer read.

- Characters are the identities (199). Their number in the game, read from the address of the picture, joins the sources.
- Tier lists: gacha.gg and PocketGamer. Great Limbus Library does not let programs like this one read it: there is only
  a button that opens its tier list in the browser.
- Build: what the identity does and its traits (gacha.gg), tips written by people (Limbus Company Tools), and the best
  team of its keyword (gacha.gg). Each part may be missing for the newest ones.
- Guides and codes: gacha.gg.
- Skills: animations of Saigo No Dante, a fan site that plays the files of the game, so they may differ from what is
  seen there; names and texts from the files of the game (Limbus-Localization-Files), sin and damage from
  limbus-calculator, or both from the pages of gacha.gg for whoever they do not have yet.
  Such an animation is a video whose frames hold brightness and colours one under the other, with its sounds apart
  (`layeredClip.ts` puts them together with WebGL). It is played from the site, never saved; the music is silent meanwhile.
- At the start: its icon, emblem, letters, picture and voice; in the player, Dante with the clock for a head.

## Wuthering Waves (25 Dec 2026)

The eighth game of the app.

- Characters: gacha.gg (whole figures) and Game8 (weapon, and the newest resonators gacha.gg gets later, with their posters
  of the official site). Rover is four characters, one for each attribute, with one picture.
- Tier lists: Game8 (one for each role, and the two endgame modes), gacha.gg and PocketGamer. A list that ranks Rover once
  gives the same place to the four.
- Builds, teams, farming: Game8. Codes: Game8 and gacha.gg.
- Resources to max: Game8 for ranks and skills, each amount checked against the one of the game, equal for everybody;
  WutheringWaves_Data for the levels.
- Skills: the animations of the "Profile Reveal" articles of the official site, played from there. Their titles are drawn
  inside the pictures: they were read one by one (`ww/skills.ts`), and whoever comes with another number of animations
  gets one entry, "Skills", with nothing guessed. An article is read again after 30 days. Next to them the videos of the
  official channel, and 13 chosen ones (`skill-videos.json`).
- Music: official playlists of KURO GAMES.
- Its theme, Solaris-3: the tower and the dial of the logo under curtains of light, ruins on the horizon, a sea made of
  waves of sound with a ribbon of it above, crystals and rain that rise; the levels of a sound under the titles. Letters:
  Smythe, free and close to those of the logo, which are drawn by hand. The emblem is drawn again after the logo; the
  picture of the start is the one of its Steam page. In the player, Rover.

## OUTERPLANE (26 Dec 2026)

The ninth game of the app. It was one of those added from the app (`x-outerplane`): whoever had it keeps the account, the
characters, the music and the sources turned off, moved to `op` when the settings are read (`settings.ts`, `ADOPTED`).
What the sections above say of OUTERPLANE as an added game, and `added/elsewhere.ts`, is no longer so.

- Characters, builds, skills and exclusive equipment: the open files of Outerpedia, the wiki of the players. Tier lists:
  Outerpedia (PvE and PvP) and gacha.gg. Guides: ten articles of Outerpedia. Codes: its page, because its file gets the
  new ones later. The texts of the files have marks for effects and items: `op/words.ts` makes plain words of them.
- Skills: names and texts at the highest level, with the official video of the hero where there is one. No source has
  an animation for each skill.
- Music: the official channel has no playlist of its songs, so its two songs are listed by their videos.
- Its theme, Mirsha: the white leaning tower and the planet over a meadow, golden orbits around an O with a star; night
  in the dark version, day in the light one. Letters: Marcellus. The emblem is drawn for the app after the logo; the
  picture of the start is the one of its Steam page. In the player, Monad Eva.
- No window over the game: see the rules in `2026-12-25-overlay-design.md`.

## Fate/Grand Order (26 Dec 2026)

The tenth and last game of the app (`fgo`), as it is on the English server. A Servant is known by its number in the game,
the same in both main sources. Whoever had it as an added game (`x-fate-grand-order`) keeps everything but the characters
chosen, whose ids were others.

- Atlas Academy (public API): Servants, pictures, skills with their numbers, materials. GamePress: tier list, builds
  (Craft Essences, skills to raise first, strengths), where to farm each material, bond points. gacha.gg: second tier
  list, without who is only on the Japanese server, and the other guides. The English server has no codes to type.
- The materials are one page each at GamePress: read once a week, with the day they were read (`readAt`).
- The pictures of Atlas Academy arrive slowly: a small one for the lists, the whole card for the page of the Servant,
  four requests at a time (`SLOW` in `http.ts`). Large portraits of every game are downloaded after the small pictures.
- Above the page of a Servant: its four Ascensions and its costumes (`looks`), with the names of the game. The one picked
  takes the place of the portrait and of the picture behind the page. They start to download when the page is opened.
- Skills: the file with all of them is read once and one Servant at a time (`objectsOf`), being too large to keep in
  memory. 246 Servants have a video of their Noble Phantasm, from the official channels.
- Music: Original Soundtrack I and III, official. IV cannot be played in Italy; II was not found.
- Its theme, Chaldea: the globe with its rings among walls of striped light, cards of the classes, the circle of the
  summons at every change of page; night in the dark version, white and gold in the light one. Letters: Cormorant
  Garamond and Alegreya Sans. The emblem is drawn for the app. In the player, Mash. Voice: WhiteCUL (VOICEVOX).
- No window over the game: it is only on phones.

## Order of the characters (26 Dec 2026)

"Sort by", above the list of every game: as the source has them, alphabetical from A to Z or from Z to A, category,
rarity. The last two are there only where they tell the characters apart.

## Search in the tier lists (26 Dec 2026)

The field above the characters is above the tier list of every game too, with the same text. It finds names, other names
and what the source ranks (a costume), hides the tiers left empty, and works between two sources as well.

## Animated themes (25 Dec 2026)

One more theme for each game of the app (`shared/game-themes.ts`), each in a dark and a light version: Astral
Express, New Eridu, Rhodes Island, Endfield, Mephistopheles, Silver Fog, Chaos, Solaris-3, Mirsha, Chaldea. The six earlier themes stay as they were.

- Settings, Theme: "Follow the game" (on by default) opens every game in its own theme; an added game, which has none,
  opens in the one picked. Picking a theme while a game with its own is open stops following. "Light version" and
  "Movement" act on the animated themes only.
- `components/Scene.tsx` draws the background on a canvas behind the page (`scenes/<theme>.ts`, 30 pictures a second) and,
  on a second one above it, what covers the page for 550 to 900 ms when the game, the tab or the character changes. A veil
  in the colour of the background keeps the text readable, thicker where there is text to read. The scene has the place of
  the cover of the game; the character of an open page is still shown, above the scene.
- The scene is behind the whole window, menu and player included, and its layers move with the mouse. What it is about
  (the clock, the eye, the planet) is at the top right, where no card covers it. What covers a change of page leaves the
  menu alone, for the YouTube video that may be there. Cards of who is not owned let the scene through.
- Settings, Animations: the cover comes on every page, only with another game, or never (`pageEffect`). The fade of the pages
  (`pageFade`) and the lists that come in one after the other (`listMotion`) have a switch each, for every theme.
- With "Movement" off, or less motion asked of Windows, there is one picture and no cover. A hidden window draws nothing.
- Tokens in `themes/<id>/tokens.css` (dark) and `light.css`; what they share is in `themes/animated`, what is only of one
  theme (shape of the cards, what they do under the mouse, the sign behind the portrait) in its `views.css`. The tests
  check the contrast of both versions.
- Measured at 1920 x 1040: 1 to 9% of the graphics card, and up to about a tenth of one processor core more than without.
