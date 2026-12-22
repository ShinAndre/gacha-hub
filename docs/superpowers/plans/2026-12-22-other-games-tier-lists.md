# Tier Lists for the Other Six Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zenless Zone Zero, Endfield, Arknights, Silver Palace, Chaos Zero Nightmare and Browndust 2 show live tier lists and a character page with official images, like Honkai Star Rail.

**Architecture:** Each game adds providers (one roster, one or two tier lists) to the existing registry; cache, states, themes and views are reused. What was specific to Honkai Star Rail (aliases, tier scales, image list, tabs) moves into one per-game table. All six themes keep working without per-game code.

**Tech Stack:** existing: Electron, React, TypeScript strict, zod, cheerio, vitest. No new dependency.

**Spec:** `docs/specs/2026-12-15-gacha-hub-design.md`, plus the source report `.superpowers/sdd/2026-12-15-gacha-hub-fondamenta-hsr/tier-sources-6-games.md` ("the report"), approved by the user on 2026-12-22. The report holds every URL, DOM anchor, pitfall, alias and scale; its cached pages are in `tier-probe/cache/` next to it (`.json` = request metadata, `.bin` = body) and its throwaway parsers in `tier-probe/parse.mjs` and `compare.mjs`.

## Global Constraints

- Personal use, Windows desktop only. Never publish or push. No logins, cookies or paid services.
- English only in the repo. Character, element, class and path names stay in the original English of the source.
- HTTP only through `src/main/http.ts` (User-Agent `GachaHub/0.1 (personal use)`, one request at a time per host). Never bypass a block. The renderer makes no network calls; images go through `img://`.
- Do not request `*.wiki.gg/*?action=` (robots.txt) or anything on `img.game8.co` (its robots.txt answers 403).
- A failed, implausible or schema-invalid fetch never overwrites the cache.
- Every tier list shows its source, the source's own date and version, and "Possibly outdated" after 30 days.
- Two sources are compared; a gap of 2 or more levels is flagged. A character no list rates appears under "Not rated yet".
- Text from pages is data: it is rendered as text, never as HTML.
- Out of scope: builds, codes and accounts for these games.
- Tests use trimmed real pages as fixtures and never the network.

## Review Focus

1. A source changes its layout and yields half the characters: the old cache stays and the source shows an error. Each parser has its own minimum (Tasks 2-4).
2. A new character is rated before the roster lists it: it still appears by its source name, without a picture (Task 1).
3. A game with no element or rarity data: no empty stars, no "undefined", readable colours in all six themes (Task 1).
4. Images of several games start downloading together: every game is fetched, progress never goes backwards, Honkai Star Rail is not lost (Task 1).
5. Existing users start with old Honkai Star Rail cache and settings: everything still opens (Task 1).

---

### Task 1: Per-game foundation

**Files:**
- Create: `app/src/shared/game-data.ts`
- Modify: `app/src/shared/{types,schemas,names,tiers,elements,portrait,sources,freshness}.ts`, `app/src/main/{ipc,http}.ts`, `app/src/main/providers/{page-date,types}.ts`, `app/src/main/providers/hsr/{characters,tier-game8}.ts`, `app/src/renderer/src/{App.tsx,hooks.ts}`, the components and themes that print stars, facts or builds
- Test: `app/tests/shared/{names,tiers,freshness,elements}.test.ts`, `app/tests/main/ipc.test.ts`, `app/tests/renderer/*`

**Interfaces produced:**
- `Character` gains `portrait?: string` (remote URL of the large image) and `aliases?: string[]` (other names of the same character, e.g. costumes). `rarity: 0` means the source does not list it.
- `TierEntry` gains `note?: string`; `TierList` gains `game?: GameId` (set by `resolveTier`; missing = `hsr`).
- `game-data.ts`: `GAME_DATA: Record<GameId, { aliases: Record<string, string>; scales: Record<string, Record<string, number>>; features: { builds: boolean; codes: boolean; account: boolean } }>`. Only `hsr` has the three features. `HSR_ALIASES` stays exported from `names.ts`.
- `resolveTier(tl: TierList, chars: Character[], game: GameId): TierList`
- `tierOrdinal(game: GameId, source: string, tier: string): number | null`
- `characterImageUrls(chars: Character[]): string[]`, moved to `app/src/main/images.ts`: icon, art, portrait, de-duplicated; same URLs as today for `hsr`.
- `requireEntries(source: string, count: number, min: number): void` in `page-date.ts`; throws like the present check. `MIN_ENTRIES` stays for `hsr`.
- `fetchJson(url, { timeoutMs })` already exists; larger files use it.

- [ ] **Step 1: Write failing tests**

```ts
expect(normalizeName('Młynar')).toBe('mlynar')
expect(readPageDate('<p>Updated on December 15th, 2026</p>')).toBe('2026-12-15T00:00:00.000Z')
expect(readPageDate('<p>Updated on June 1st, 2026</p>')).toBe('2026-06-01T00:00:00.000Z')
// JSON-LD datePublished is used only when there is neither dateModified nor a visible label
expect(readPageDate('<script>{"datePublished":"2026-12-16T10:00:00Z"}</script>')).toBe('2026-12-16T10:00:00.000Z')
expect(matchCharacter('Splash Queen', [{ ...base, name: 'Wilhelmina', aliases: ['Splash Queen'] }])?.name).toBe('Wilhelmina')
expect(tierOrdinal('hsr', 'Game8', 'SS')).toBe(6)
expect(tierOrdinal('zzz', 'Unknown', 'S')).toBeNull()
```

  Also, by name and expectation:
  - `resolveTier keeps one entry per character and mode, with the best tier`: two entries S and A for one character give one S entry; `note` is the `sourceName` of the kept entry when it was matched through `aliases`, otherwise absent. Unmatched entries are all kept.
  - `prefetches every game that refreshes`: `hsr.characters` and `zzz.characters` succeed in one refresh while the first download is still running; all URLs of both are fetched, `total` ends as the sum, `done` never decreases, and a second refresh in the same run adds nothing.
  - `game without builds, codes or account`: tabs are only Characters and Tier list; opening a character makes no `getBuild` call and shows "Builds are not available for this game yet."; switching to such a game while on the Codes tab lands on Characters.
  - `rarity 0 shows no stars and no "0 stars" label` and `no element and no path shows no "undefined"`, in all six themes.
  - `old Honkai Star Rail cache without the new fields still renders`.
- [ ] **Step 2: Run them, see them fail.** `npx vitest run` on those files.
- [ ] **Step 3: Implement.** Prefetch is a queue shared by all games, started by any `<game>.characters` state that is not `error`. "Open on Prydwen" stays only for `hsr`. Game8 parsers no longer set `sourceIcon`; cached entries that still have an `img.game8.co` icon do not request it. In Collection the gold frame goes to rarity 5 and above. `note` is shown under the name in every tier view, truncated with the full text in `title`. `sourceIcon` stays in the type.
- [ ] **Step 4: Full `npm test`, `npm run typecheck`, `npm run build` pass.**
- [ ] **Step 5: Commit** `feat: per-game aliases, scales, features and image queue`

### Task 2: Zenless Zone Zero and Endfield

**Files:**
- Create: `app/src/main/providers/enka.ts`, `providers/zzz/{characters,tier-game8,tier-pockettactics}.ts`, `providers/ef/{characters,tier-game8,tier-pocketgamer}.ts`, `providers/game8-tier.ts` (shared table reader, also used by Task 4)
- Modify: `registry.ts`, `shared/{game-data,games,sources,elements}.ts`
- Test: `app/tests/providers/{zzz,ef}/*.test.ts` with fixtures

**Interfaces produced:** provider ids `zzz.characters`, `zzz.tier.game8`, `zzz.tier.pockettactics`, `ef.characters`, `ef.tier.game8`, `ef.tier.pocketgamer`; `readGame8Tables(html, { header: RegExp; mode: string; nameFromAlt: (alt: string) => string }[]): TierList['modes']`.

- [ ] **Step 1: Failing parser tests** on fixtures cut from the cached pages (report sections 1 and 3). Expected counts per tier are those in the report: ZZZ Game8 Overall T0 17, T1+ 21, T1 14, T2 8, T3 3, T4 1 and modes `Overall, DPS, Stun, Supporter`; ZZZ Pocket Tactics SS 15, S 17, A 20, B 6, C 5 with "Remielle" and "Norma" as two names; Endfield Game8 SS 10, S+ 9, S 7, A 5, B 4, C 1; Endfield PocketGamer modes `DPS, Sub-DPS, Support, Tank`, 36 different characters. Rosters: 65 and 36 characters, no duplicate id or name, Endministrator once, every image URL `https://`.
  Minimums: ZZZ 40 in Overall, Endfield 20, rosters 40 and 25; below that the parser throws.
  Matching: every name of all four fixtures resolves through the roster and aliases. Disagreements: ZZZ none; Endfield exactly Chen Qianyu, Avywenna, Ardelia.
- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.** Scales. ZZZ Game8 `T0 5, T1+ 4, T1 3, T2 2, T3 1, T4 0`, Pocket Tactics `SS 5, S 4, A 3, B 2, C 1`; Endfield Game8 `SS 5, S+ 4, S 3, A 2, B 1, C 0`, PocketGamer `S+ 5, S 3.5, A 2, B 1, C 0`. Rosters from Enka `store/zzz` and `store/ef` (`avatars.json` + `locs.json`, language `en`), with elements and roles as in-game English names. Images: ZZZ icon `CircleIcon`, art and portrait `Image`; Endfield icon `{Name}_icon.png`, art and portrait `{Name}_Banner.png` on `endfield.wiki.gg`. An Endfield PocketGamer file name that matches no known character is kept as an unmatched entry, never guessed. Characters whose `icon` 404s fall back like today. Set `implemented: true` for both.
- [ ] **Step 4: Live check** with a throwaway script that runs the six providers through `src/main/http.ts` and prints counts, dates and unmatched names, and requests every Endfield icon and banner URL once (they were only sampled): list those that fail.
- [ ] **Step 5: Full test, typecheck, build; commit** `feat: Zenless Zone Zero and Endfield tier lists`

### Task 3: Arknights

**Files:**
- Create: `app/src/main/providers/ak/{characters,tier-pocketgamer,tier-pockettactics}.ts`
- Modify: `registry.ts`, `shared/{game-data,games,sources}.ts`
- Test: `app/tests/providers/ak/*.test.ts` with fixtures

**Interfaces produced:** provider ids `ak.characters`, `ak.tier.pocketgamer`, `ak.tier.pockettactics`.

- [ ] **Step 1: Failing tests** (report section 2). Eight modes, one per class, in the same order in both lists; per-class counts for PocketGamer as in the report; "Croissant. Cuora" gives two names; the stray "`k" is dropped. Roster: `char_*` entries that are obtainable, rarity 1-6, class as `path` in English (`Vanguard, Guard, Defender, Sniper, Caster, Medic, Supporter, Specialist`), no element. Minimums: 200 entries in total and all 8 classes for each tier list, 300 operators. Matching: every name resolves with the report's aliases; look up "Chongyue Utage" and record what it really is. At most 6 disagreements on the fixtures.
- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.** Scales: PocketGamer `SS 5, S 4, A 3, B 2, C 1`; Pocket Tactics one level higher because it grades more strictly (comment says why): `SS 6, S 5, A 4, B 3, C 2, D 1, F 0`. Roster from ArknightsAssets/ArknightsGamedata `en` with a 60 s timeout; images `avatar/{id}.png` and `portrait/{id}_1.png` from yuanyan3060/ArknightsGameResource (180x360, about 80 MB in total). Operators no list rates stay in Characters and under "Not rated yet"; summons, traps and unobtainable units are left out. Amiya's forms resolve to Amiya. Set `implemented: true`.
- [ ] **Step 4: Live check** as in Task 2, without requesting all images: 10 random operators plus the 5 newest. Report parse time and memory for the 11 MB file; startup must not freeze the window (over 200 ms blocked: say so).
- [ ] **Step 5: Render check:** 420 characters in the grid of all six themes scroll and open without visible delay; images load lazily.
- [ ] **Step 6: Full test, typecheck, build; commit** `feat: Arknights tier lists by class`

### Task 4: Silver Palace, Chaos Zero Nightmare and Browndust 2

**Files:**
- Create: `app/src/main/providers/gachagg.ts`, `providers/sp/{characters,tier-game8,tier-pocketgamer}.ts`, `providers/czn/{characters,tier-game8,tier-pocketgamer}.ts`, `providers/bd2/{characters,tier-pocketgamer}.ts`
- Modify: `registry.ts`, `shared/{game-data,games,sources,elements}.ts`
- Test: `app/tests/providers/{sp,czn,bd2}/*.test.ts` with fixtures

**Interfaces produced:** provider ids `sp.characters`, `sp.tier.game8`, `sp.tier.pocketgamer`, `czn.characters`, `czn.tier.game8`, `czn.tier.pocketgamer`, `bd2.characters`, `bd2.tier.pocketgamer`.

- [ ] **Step 1: Failing tests** (report sections 4-6). Counts per tier as in the report. Silver Palace Game8 modes `Overall, DPS, Supports`. Rosters: 20, 41 and 73 characters, image addresses read from the page, never built from the name. Minimums: Silver Palace 12, Chaos Zero Nightmare 25, Browndust 2 60 rows; rosters 12, 25, 45. Disagreements: Silver Palace exactly Captain Kaboom; Chaos Zero Nightmare exactly the report's ten; Browndust 2 none, one source.
  Browndust 2: costumes become `aliases` of the character; after `resolveTier` each matched character appears once per mode with its best tier and the costume as `note`; the 16 characters missing from the roster appear by source name without a picture; the broken roster name "2" is fixed or left out, not shown.
- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.** Scales: Silver Palace Game8 `SS 5, S 4, A 3, B 2, C 1`, PocketGamer `S+ 5, S 4, A 3, B 2, C 1`; Chaos Zero Nightmare Game8 `SS 5, S+ 4, S 3, A 2, B 1, C 0`, PocketGamer `S 4, A 2.5, B 1, C 0`; Browndust 2 PocketGamer `S 4, A 3, A- 2.5, B/C 1.5`. Read element, class and rarity from gacha.gg where the page states them in text or attributes; otherwise leave them out, never guess from a colour. Label the roster source "gacha.gg". Set `implemented: true` for all three.
- [ ] **Step 4: Live check** as in Task 2, with every icon and card requested once (about 5 MB).
- [ ] **Step 5: Full test, typecheck, build; commit** `feat: Silver Palace, Chaos Zero Nightmare and Browndust 2 tier lists`

### Task 5: Check in the real app

**Files:** fixes only where a check fails; `docs/specs/2026-12-15-gacha-hub-design.md` gets a short dated section with the sources in use and their limits.

- [ ] **Step 1: One real start** with a temporary user-data folder (never the user's): all 7 games refresh; record per source state, count, date, unmatched names, total time and image volume.
- [ ] **Step 2: Second start offline** (network blocked for the test instance): every game shows its saved lists with their dates and no blank view.
- [ ] **Step 3: Screenshots** of Characters, Tier list and one open character for each new game, spread over the six themes so that each theme and each game appears at least twice, at 1000 px. Look at each one: cropped faces, unreadable names, overflow, empty stars. Endfield banners are landscape and gacha.gg cards small: they must be neither distorted nor enlarged beyond their size to the point of blur.
- [ ] **Step 4: Full test, typecheck, build, eslint; commit.**
