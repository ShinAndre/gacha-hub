# Gacha Hub, phases 1-2 (foundations + HSR): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a Windows `.exe` that refreshes the Honkai Star Rail sources at every start. It shows tier lists, characters with builds, teams and guides, active codes and the account's showcase with full equipment, with 3 selectable themes.

**Architecture:** Electron's main process runs the "providers". Each provider downloads one source, validates the data with zod and saves it in a JSON cache. The React renderer receives the data and the state of the sources through typed IPC and never makes network requests. The 3 themes share data and logic, and each provides CSS tokens and 3 views of its own: character grid, character page, tier list.

**Tech Stack:** Electron 33+, electron-vite, React 18, TypeScript (strict), zod, cheerio (HTML reading), vitest + @testing-library/react, electron-builder (target `portable`), @fontsource (fonts included).

**Spec:** `docs/specs/2026-12-15-gacha-hub-design.md`

Outside this plan (later plans): ZZZ (phase 3), Arknights (phase 4), Endfield, Browndust 2, Silver Palace, CZN (phase 5). The sidebar already shows all 7 games; those not implemented show "Coming soon".

## Global Constraints

- Windows desktop only, personal use. No login, passwords or cookies. No paid services.
- The renderer makes no network requests: everything goes through main. Images through the `img://` protocol.
- Every piece of data shown states its source and date. Source states: `fresh` | `saved` | `error`.
- If a source fails or does not pass the schema, the previous cache must NOT be overwritten.
- HTTP: User-Agent `GachaHub/0.1 (personal use)`, timeout 15 s, 2 retries, at most one request at a time per host.
- Prydwen: read only the public HTML pages. No `/page-data/` (it answers 410 on purpose).
- HSR final stats: sum of Mihomo's `attributes` and `additions`, without recalculations.
- English only (user rule, 2026-12-22): UI copy, code, identifiers, comments, tests, docs and commit messages. Any Italian UI string quoted in the tasks below is implemented in English. Missing fields: "not listed by the source". No active codes: "No active codes".
- Redemption link: `https://hsr.hoyoverse.com/gift?code=<CODE>`.
- Themes: `cinematico` (Saira Condensed + Saira), `collezione` (Unbounded + Manrope), `tattico` (Chakra Petch + IBM Plex Sans). Visual reference: `prototype/styles/*.html`.
- Images: at start all the missing ones are downloaded in the background (icons, cards, large portraits), then they stay in the cache. Decision of the user.
- The builds of a character are downloaded when its page is opened, once per start, and then stay in the cache. It is my choice, to avoid about 80 requests to Prydwen at start. Tier lists, characters and codes are all refreshed at start.

## Review Focus

1. Start without network or with a source timing out: the app starts, shows the saved copy with its date and the notice. No empty screen and no crash. Test in Task 2.
2. A site that changes layout: the parser returns 0 entries or partial data. The state becomes `error` (or `saved` if there is a cache) and the old cache stays intact. Test in Task 2 and Task 7.
3. Different names between sources ("Trailblazer", "March 7th (The Hunt)", "Dan Heng • Imbibitor Lunae", "Topaz & Numby"): the character is shown anyway, with the source's name, and the failed match goes to the log. Test in Task 3 and Task 7.
4. Wrong UID, private showcase or Mihomo offline: clear message, the owned characters do not change and the saved UID is not deleted. Test in Task 10.
5. A code active for one source and expired for another: it is shown as "uncertain" with the sources. A code present only among the expired ones does not appear. Test in Task 9.

---

## File map

```
package.json, electron.vite.config.ts, electron-builder.yml, tsconfig*.json, vitest.config.ts
src/shared/types.ts            common types (GameId, Character, TierList, Build, Code, Showcase, SourceState, Cached)
src/shared/schemas.ts          matching zod schemas
src/shared/names.ts            normalizeName, matchCharacter
src/shared/codes.ts            mergeCodes
src/shared/games.ts            list of the 7 games (id, name, colour, implemented)
src/main/index.ts              window, img protocol, refresh start
src/main/http.ts               fetchText / fetchJson
src/main/cache.ts              readCache / writeCache
src/main/refresh.ts            runProvider / refreshGame / refreshAll
src/main/images.ts             img:// protocol with disk cache
src/main/settings.ts           settings (theme, uid, owned, disabled sources)
src/main/ipc.ts                IPC handlers
src/preload/index.ts           typed window.hub API
src/main/providers/types.ts    Provider interface
src/main/providers/registry.ts providers per game
src/main/providers/hsr/characters.ts | tier-prydwen.ts | build-prydwen.ts | codes-hoyo.ts | codes-pocketgamer.ts | account-mihomo.ts
src/renderer/src/App.tsx, store.ts, hooks.ts
src/renderer/src/components/   Sidebar, Tabs, SourceBadge, CodesView, AccountView, EquipPanel, SettingsView
src/renderer/src/themes/<theme>/{tokens.css, CharacterGrid.tsx, CharacterDetail.tsx, TierListView.tsx}
src/renderer/src/themes/index.ts  theme registry
fixtures/hsr/                  saved sample responses and pages
scripts/save-fixture.ts        downloads a URL into fixtures/ (development only)
tests/...                      mirror src/
```

---

### Task 1: Project structure and HTTP client

**Files:**
- Create: electron-vite `react-ts` project in the `app/` folder, `app/src/main/http.ts`, `app/tests/main/http.test.ts`, `app/scripts/save-fixture.ts`
- All the later paths are relative to `app/`.

**Interfaces:**
- Produces: `fetchText(url: string, opts?: { timeoutMs?: number; retries?: number }): Promise<string>`, `fetchJson<T>(url: string, opts?): Promise<T>`, `class HttpError extends Error { status?: number; url: string }`

- [ ] **Step 1:** `git init` in the main folder. Then `npm create @quick-start/electron@latest app -- --template react-ts`, then install `zod cheerio` and, as development dependencies, `vitest @testing-library/react @testing-library/jest-dom jsdom tsx`. Add the script `"test": "vitest run"`.
- [ ] **Step 2: Failing test** in `tests/main/http.test.ts`, with `global.fetch` mocked through `vi.fn`:
  - `sends user agent`: the `User-Agent` header is `GachaHub/0.1 (personal use)`.
  - `retries twice then throws HttpError`: with fetch answering 503, there are 3 calls in total, then an `HttpError` with `status === 503`.
  - `times out`: a fetch that never answers and `timeoutMs: 50` produce an `HttpError` with a message containing `timeout`.
  - `serializes per host`: two simultaneous calls to the same host do not overlap (the counter of calls in progress never exceeds 1).
- [ ] **Step 3:** `npm test -- http`. Expected: FAIL (missing module).
- [ ] **Step 4:** Implement `src/main/http.ts`: `AbortController` for the timeout, queue of promises per host (`Map<string, Promise>`), a new attempt only on a network error or status ≥ 500.
- [ ] **Step 5:** `npm test -- http`. Expected: PASS.
- [ ] **Step 6:** `scripts/save-fixture.ts <url> <path>` uses `fetchText` and writes the result in `fixtures/`. It is run with `npx tsx`.
- [ ] **Step 7:** `npm run dev` opens the empty window. Commit: `chore: scaffold electron app and http client`.

### Task 2: Common types, cache and refresh engine

**Files:**
- Create: `src/shared/types.ts`, `src/shared/schemas.ts`, `src/shared/games.ts`, `src/main/cache.ts`, `src/main/refresh.ts`, `src/main/providers/types.ts`
- Test: `tests/main/refresh.test.ts`, `tests/main/cache.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  type GameId = "hsr"|"zzz"|"ak"|"ef"|"bd2"|"sp"|"czn";
  type SourceKind = "characters"|"tier"|"build"|"codes"|"account";
  interface SourceState { providerId: string; kind: SourceKind; label: string; state: "fresh"|"saved"|"error"; fetchedAt?: string; error?: string }
  interface Cached<T> { providerId: string; sourceUrl: string; fetchedAt: string; data: T }
  interface Character { id: string; game: GameId; name: string; rarity: number; element?: string; path?: string; icon: string; art: string; card?: string }
  interface TierEntry { characterId: string | null; sourceName: string; sourceIcon?: string; tier: string; role?: string }
  interface TierList { source: string; sourceUrl: string; modes: { mode: string; tiers: string[]; entries: TierEntry[] }[] }
  interface Build { characterId: string; source: string; sourceUrl: string; weapons: string[]; sets: string[]; planars: string[]; mainStats: Record<string,string>; subStats: string[]; skillPriority: string | null; teams: { name: string; members: string[] }[]; summary: string }
  interface Code { code: string; rewards: string; status: "active"|"uncertain"; seenActiveIn: string[]; seenExpiredIn: string[]; lastSeen: string }
  ```
  (`Showcase` is defined in Task 10.)
- Produces (`games.ts`): `GAMES: { id: GameId; name: string; color: string; implemented: boolean }[]`, with the order and names of the spec. Only `hsr` has `implemented: true`.
- Produces (`providers/types.ts`): `interface Provider<T> { id: string; game: GameId; kind: SourceKind; label: string; sourceUrl: string; schema: z.ZodType<T>; fetch(): Promise<T> }`
- Produces (`cache.ts`): `readCache<T>(dir: string, id: string): Promise<Cached<T> | null>`, `writeCache<T>(dir: string, c: Cached<T>): Promise<void>`. Atomic write: first a temporary file, then a rename.
- Produces (`refresh.ts`): `runProvider<T>(p: Provider<T>, cacheDir: string, now?: () => Date): Promise<{ state: SourceState; data: T | null }>`, `refreshGame(game: GameId, providers: Provider<unknown>[], cacheDir: string, onUpdate: (s: SourceState, data: unknown) => void): Promise<void>`, `refreshAll(order: GameId[], …)`: the open game first, then the others.

- [ ] **Step 1: Failing tests** in `refresh.test.ts`, with a fake provider and a temporary folder:
  - `fresh on success`: state `fresh`, the cache is written and `fetchedAt` matches `now()`.
  - `saved when fetch throws and cache exists`: state `saved`, `fetchedAt` is that of the cache, `error` is set and the data is that of the cache. (Review Focus 1)
  - `error when fetch throws and no cache`: state `error`, data `null`.
  - `schema failure does not overwrite cache`: the provider returns `{entries: []}` with a schema that requires `.min(1)`, so the state is `saved` and the cache file stays identical byte for byte. (Review Focus 2)
  - `refreshAll orders current game first`: with the order `["zzz","hsr"]` and the current game `hsr`, the first `onUpdate` concerns a provider of `hsr`.
- [ ] **Step 2:** `npm test -- refresh cache`. Expected: FAIL.
- [ ] **Step 3:** Implement `cache.ts`, `refresh.ts`, `schemas.ts` (one zod schema per type; `TierList` and the character list require `.min(1)`) and `games.ts`.
- [ ] **Step 4:** `npm test`. Expected: PASS. Commit: `feat: cache and refresh engine with source states`.

### Task 3: Name matching

**Files:** Create `src/shared/names.ts`. Test `tests/shared/names.test.ts`.

**Interfaces:**
- Produces: `normalizeName(s: string): string`, `matchCharacter(name: string, chars: Character[], aliases?: Record<string,string>): Character | null`, `HSR_ALIASES: Record<string,string>`

- [ ] **Step 1: Failing tests:**
  - `normalizeName("Dan Heng • Imbibitor Lunae") === "danhengimbibitorlunae"` and `normalizeName("Topaz & Numby") === "topaznumby"`.
  - `matchCharacter("Kafka", chars)?.id === "1005"`.
  - With the alias `{"imbibitorlunae":"danhengimbibitorlunae"}`: `matchCharacter("Imbibitor Lunae", chars, aliases)` finds the right character.
  - `matchCharacter("Nonexistent Character", chars) === null`. (Review Focus 3)
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement: lower case, NFD without diacritics, removal of everything that is not `[a-z0-9]`, then a direct search and finally a search through aliases. `HSR_ALIASES` starts with the variants of the Trailblazer and March 7th discovered in the fixture of Task 7.
- [ ] **Step 4:** Run the test. Expected: PASS. Commit.

### Task 4: Images with disk cache

**Files:** Create `src/main/images.ts`. Modify `src/main/index.ts`. Test `tests/main/images.test.ts`.

**Interfaces:**
- Produces: `toImgUrl(remote: string): string`, which returns `img://cache/<sha1>.<ext>?src=<encodeURIComponent(remote)>`; `registerImageProtocol(cacheDir: string): void`; `resolveImage(cacheDir, remote, fetchBuf): Promise<{ path: string; fromCache: boolean }>`; `prefetchImages(cacheDir: string, remotes: string[], fetchBuf, onProgress?: (done: number, total: number) => void): Promise<{ downloaded: number; failed: number }>`, which downloads in the background only the images not yet in the cache, one at a time per host.
- Consumes: `fetchText` is not suitable for binaries. Add `fetchBuffer(url, opts): Promise<Buffer>` to `http.ts`, with the same rules.

- [ ] **Step 1: Failing tests:**
  - `downloads once`: two calls to `resolveImage` with the same URL produce a single call to `fetchBuf`, and the second returns `fromCache === true`.
  - `rejects non-https`: with `http://…` or `file://…` an error is thrown.
  - `prefetch skips cached and survives failures`: out of 3 URLs, 1 of which is already cached and 1 fails, the result is `{downloaded: 1, failed: 1}`, without exceptions.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement with `protocol.handle("img", …)`, registered as privileged (`secure`, `supportFetchAPI`) before `app.whenReady`. If the download fails and the file is not in the cache, answer 404: the renderer shows the placeholder.
- [ ] **Step 4:** Run the test. Expected: PASS. Commit.

### Task 5: Settings, IPC and preload

**Files:** Create `src/main/settings.ts`, `src/main/ipc.ts`, `src/preload/index.ts`, `src/renderer/src/store.ts`. Test `tests/main/settings.test.ts`.

**Interfaces:**
- Produces (`settings.ts`):
  ```ts
  interface Settings { theme: "cinematico"|"collezione"|"tattico"; uid: Partial<Record<GameId,string>>; owned: Partial<Record<GameId,string[]>>; disabledProviders: string[]; lastGame: GameId }
  loadSettings(file: string): Promise<Settings>; saveSettings(file: string, s: Settings): Promise<void>; DEFAULT_SETTINGS: Settings
  ```
  Default: theme `cinematico`, game `hsr`. A corrupt or missing file returns the defaults without errors.
- Produces (preload, `window.hub`): `getSettings(): Promise<Settings>`, `setSettings(patch: Partial<Settings>): Promise<Settings>`, `onSource(cb: (s: SourceState, data: unknown) => void): () => void`, `refreshAll(): Promise<void>`, `getBuild(game: GameId, characterId: string): Promise<{ state: SourceState; data: Build | null }>`, `linkAccount(game: GameId, uid: string): Promise<{ state: SourceState; data: Showcase | null }>`, `openExternal(url: string): Promise<void>` (only `https://`), `clearCache(): Promise<void>`
- Produces (`store.ts`): React store (useSyncExternalStore) with `sources: Record<string, SourceState>` and `data: Record<string, unknown>` by providerId, plus `settings`.

- [ ] **Step 1: Failing tests:** an invalid JSON file returns `DEFAULT_SETTINGS`; after saving and loading the data is identical; `openExternal("file:///c:/x")` is rejected; `refreshAll` skips the providers in `disabledProviders` (the state of that source is not emitted).
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement. In `index.ts`, at start: `refreshAll` with the current game equal to `settings.lastGame`, events to the renderer, `contextIsolation: true` and `nodeIntegration: false`.
- [ ] **Step 4:** Run the test. Expected: PASS. Commit.

### Task 6: HSR characters provider (StarRailRes)

**Files:** Create `src/main/providers/hsr/characters.ts`, `src/main/providers/registry.ts`, `fixtures/hsr/characters.json` (saved with save-fixture). Test `tests/providers/hsr/characters.test.ts`.

**Interfaces:**
- Consumes: `Provider`, `fetchJson`, `toImgUrl`
- Produces: `hsrCharacters: Provider<Character[]>` with id `hsr.characters`. It reads `https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_new/en/characters.json`. For each entry `icon = SRH + "icon/character/{id}.png"` and `art = SRH + "image/character_preview/{id}.png"`; `element` and `path` come from the source's fields. If `parseCharacters(json): Character[]` exists, the provider uses it.
- Produces: `providersFor(game: GameId): Provider<unknown>[]`
- After a successful refresh of `hsr.characters`, `index.ts` calls `prefetchImages` with the `icon` and `art` of all the characters, plus `image/character_portrait/{id}.png` (the large portrait of the Cinematic theme). It is a decision of the user: all the images are downloaded at start. This is needed only the first time, then they stay in the cache. The sidebar shows "Images: X/Y" until it finishes.

- [ ] **Step 1: Failing tests** (on the fixture): `parseCharacters` returns more than 50 entries; the one with `id === "1005"` has `name === "Kafka"`, `rarity === 5` and an icon ending with `icon/character/1005.png`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit.

### Task 7: HSR tier list from Game8 + Beebom (redone on 2026-12-17)

> Prydwen answers 403 (Cloudflare) to the honest User-Agent and we do not work around it. Decision of the user: the data comes from Game8; in the interface there will be an "Open on Prydwen" button that opens `https://www.prydwen.gg/star-rail/tier-list` in the system browser (Task 11). Commit 0299ac7 (Prydwen parser, aliases) stays as a reference: `HSR_ALIASES` and `NAME_OVERRIDES` are kept, `tier-prydwen.ts` is removed together with its registry entry.

**Rules on sources** (approved by the user, valid for all the games):
- Every `TierList` carries `sourceUpdated?: string` (ISO date read from the page: JSON-LD `dateModified` or "Last updated on: …"/"Updated: …") and `version?: string` (e.g. "4.7", if the page states it).
- `stale`: the UI shows it if `sourceUpdated` is more than 30 days older than `now`. The calculation goes in `src/shared/freshness.ts`, `isStale(sourceUpdated, now)`, and is reused by the codes.
- Two sources where they exist: the UI puts the tiers side by side and points out a character with a disagreement ≥ 2 levels.
- Plausibility check: fewer than 20 entries, or no recognised tier, is an error; the cache is not touched.
- Characters in `hsr.characters` without an entry in the tier list → "not rated yet" (calculated by the UI).

**Files:** Create `src/main/providers/hsr/tier-game8.ts`, `src/main/providers/hsr/tier-beebom.ts`, `src/shared/freshness.ts`, fixtures `fixtures/hsr/game8-tier.html`, `fixtures/hsr/beebom-tier.html`. Modify `types.ts`/`schemas.ts` (fields above), `registry.ts`. Delete `tier-prydwen.ts` and its test. Test `tests/providers/hsr/tier-game8.test.ts`, `tier-beebom.test.ts`, `tests/shared/freshness.test.ts`.

**Interfaces:**
- `parseGame8Tier(html): TierList`, `hsrTierGame8: Provider<TierList>` id `hsr.tier.game8`, URL `https://game8.co/games/Honkai-Star-Rail/archives/409604`.
- `parseBeebomTier(html): TierList`, `hsrTierBeebom: Provider<TierList>` id `hsr.tier.beebom`, URL `https://beebom.com/honkai-star-rail-character-tier-list/`.
- `isStale(sourceUpdated: string | undefined, now: string, days = 30): boolean` (without a date → `false`, the UI shows "date not listed by the source").

- [ ] **Step 1:** save the two fixtures with `scripts/save-fixture.ts` (honest UA; if one answers 403, that source is discarded and reported).
- [ ] **Step 2: Failing tests**, for each fixture:
  - at least 1 mode and at least 20 entries; every `tier` is among those declared by the page; `"Kafka"` is there; no empty `sourceName`;
  - `sourceUpdated` is a valid ISO date; Game8: `version` not empty if the title contains it;
  - every `sourceName` finds a character with `matchCharacter(…, parseCharacters(fixture), HSR_ALIASES)`; for those that fail, aliases are added or (only if the character is really missing from StarRailRes) a commented allowlist;
  - `parse…("<html></html>")` throws;
  - `isStale`: 31 days → true, 29 → false, undefined → false.
- [ ] **Step 3:** FAIL. **Step 4:** implement with cheerio. **Step 5:** PASS, full suite, commit.

### Task 8: HSR builds, teams and guide from Game8 (on request)

**Files:** Create `src/main/providers/hsr/build-game8.ts`, fixtures `fixtures/hsr/game8-builds-index.html`, `fixtures/hsr/game8-kafka.html`. Modify `src/main/ipc.ts` (`getBuild`, a stub today). Test `tests/providers/hsr/build-game8.test.ts`.

**Interfaces:**
- The index `https://game8.co/games/Honkai-Star-Rail/archives/633162` lists the build pages per character: `parseGame8BuildIndex(html): Record<string /*sourceName*/, string /*url*/>` (provider `hsr.buildindex.game8`, refreshed at every start like the other sources).
- `parseGame8Build(html, characterId, url): Build` with `sourceUpdated?` as above.
- `getBuild(game, characterId)`: validates `game` (known GameId) and `characterId` (existing in `hsr.characters`), finds the URL through the index + `matchCharacter(…, HSR_ALIASES)`, downloads at most once per start per character (`Set` in memory), then cache. Character without a page → error state "Build not available on Game8".

- [ ] **Step 1:** save the fixtures of the index and of Kafka's page.
- [ ] **Step 2: Failing tests:**
  - the index contains an entry that matches Kafka (1005);
  - `weapons` contains `"Patience Is All You Need"`; `sets.length >= 1`; `mainStats` has at least Body, Feet, Planar Sphere and Link Rope (labels as on the page); `teams.length >= 1`; `summary` not empty and < 600 characters; `sourceUpdated` ISO date;
  - HTML without a build section: empty/null fields, no exception (UI: "not listed by the source");
  - `getBuild` with an unknown `characterId` → error without network; a second call in the same start does not repeat the request.
- [ ] **Step 3:** FAIL. **Step 4:** implement. **Step 5:** PASS, full suite, commit.

### Task 9: HSR codes (hoyo-codes + PocketGamer) and merging

**Files:** Create `src/main/providers/hsr/codes-hoyo.ts`, `src/main/providers/hsr/codes-pocketgamer.ts`, `src/shared/codes.ts`, `fixtures/hsr/hoyo-codes.json`, `fixtures/hsr/pocketgamer-codes.html`. Test `tests/shared/codes.test.ts`, `tests/providers/hsr/codes.test.ts`.

**Interfaces:**
- Produces: `interface CodeReport { source: string; active: { code: string; rewards: string }[]; expired: string[] }`, `hsrCodesHoyo: Provider<CodeReport>` (id `hsr.codes.hoyo`, URL `https://hoyo-codes.seria.moe/codes?game=hkrpg`, where `status === "OK"` is active and the rest expired), `hsrCodesPocketgamer: Provider<CodeReport>` (id `hsr.codes.pocketgamer`, URL `https://www.pocketgamer.com/honkai-star-rail/codes/`), `mergeCodes(reports: CodeReport[], now: string): Code[]`
- Rule of `mergeCodes`:
  - The comparison between codes ignores upper and lower case.
  - A code is `active` if it is active in at least one source and expired in none.
  - It is `uncertain` if it is active in one source and expired in another.
  - If it is only expired it is left out.
  - For the rewards the longest description counts.
  - Order: first the `active` ones, then the `uncertain` ones.

- [ ] **Step 1: Failing tests** (`codes.test.ts`):
  - A active in hoyo and absent from PocketGamer: the result is `active`.
  - `STARRAILGIFT` active in hoyo and expired in PocketGamer: the result is `uncertain`, with `seenExpiredIn` equal to `["PocketGamer"]`. (Review Focus 5)
  - A code that is only expired does not appear.
  - `"abc"` and `"ABC"` produce a single entry.
- [ ] **Step 2:** Parser tests on the fixtures: hoyo produces at least one active code; PocketGamer produces `active` and `expired` as arrays; an empty HTML produces an error.
- [ ] **Step 3:** FAIL. **Step 4:** Implement. **Step 5:** PASS. Commit.

### Task 10: HSR account (Mihomo) and ownership

**Files:** Create `src/main/providers/hsr/account-mihomo.ts`, `fixtures/hsr/mihomo-700000000.json`. Modify `src/main/ipc.ts` (`linkAccount`), `src/shared/types.ts`. Test `tests/providers/hsr/account.test.ts`.

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  interface Stat { field: string; name: string; display: string }
  interface ShowcaseCharacter { id: string; name: string; level: number; rank: number; element: { name: string; color: string }; path: string; icon: string; preview: string; portrait: string;
    lightCone: { name: string; level: number; rank: number; icon: string } | null;
    relics: { name: string; level: number; icon: string; main: Stat; subs: Stat[] }[];
    sets: { name: string; num: number }[]; finalStats: Stat[]; skills: { name: string; level: number; max: number }[] }
  interface Showcase { game: GameId; uid: string; nickname: string; level: number; characters: ShowcaseCharacter[] }
  ```
- Produces: `parseMihomo(json: unknown, uid: string): Showcase`. URL: `https://api.mihomo.me/sr_info_parsed/<uid>?lang=en`; the icon paths are resolved relative to StarRailRes. `finalStats` groups by `field` the sum of `attributes` and `additions`. The sets keep the highest `num` per name. `skills` includes only those with `max_level > 1`.
- Produces: `mergeOwned(manual: string[], showcase: Showcase | null): string[]`, which returns the union of the ids without duplicates.
- `linkAccount`:
  - validates the UID with `/^\d{9,10}$/`;
  - on success saves the UID and adds the showcase ids to `owned.hsr`;
  - on error leaves `uid` and `owned` unchanged.

- [ ] **Step 1: Save the fixture.** Copy `../prototype/mihomo-700000000.json` (real response saved on 2026-12-15) to `fixtures/hsr/mihomo-700000000.json`.
- [ ] **Step 2: Failing tests:**
  - `nickname === "TestPlayer"` and `level === 69`.
  - 6 characters.
  - Kafka (`"1005"`):
    - `lightCone.name === "Patience Is All You Need"`, `relics.length === 6`;
    - `sets` contains `{name:"Band of Sizzling Thunder", num:4}`;
    - the `crit_rate` stat has `display` equal to `"13.7%"` and the `hp` stat has `display` equal to `"3450"`.
  - `linkAccount` with `"abc"` returns the state `error` and leaves the settings unchanged.
  - If Mihomo answers 404 (mocked fetch), the state is `error`, `owned` stays unchanged and the previous UID stays saved. (Review Focus 4)
  - `mergeOwned(["1102"], showcase)` contains `"1102"` and `"1005"` without duplicates.
- [ ] **Step 3:** FAIL. **Step 4:** Implement. **Step 5:** PASS. Commit.

### Task 11: Interface shell, themes and settings

**Files:** Create `src/renderer/src/App.tsx`, `hooks.ts`, `components/{Sidebar,Tabs,SourceBadge,SettingsView}.tsx`, `themes/index.ts`, `themes/{cinematico,collezione,tattico}/tokens.css`. Install `@fontsource/saira-condensed @fontsource/saira @fontsource/unbounded @fontsource/manrope @fontsource/chakra-petch @fontsource/ibm-plex-sans`. Test `tests/renderer/shell.test.tsx`.

**Interfaces:**
- Produces (`themes/index.ts`):
  ```ts
  interface ThemeViews { CharacterGrid: FC<GridProps>; CharacterDetail: FC<DetailProps>; TierListView: FC<TierProps> }
  const THEMES: Record<Settings["theme"], { label: string; views: ThemeViews }>
  ```
  Until Tasks 12-14 are ready, the views are placeholders.
- Produces (`hooks.ts`): `useGameData(game)` returns `{ characters: Character[]; tier: TierList | null; codes: Code[]; owned: Set<string>; sources: SourceState[] }`. `codes` is the result of `mergeCodes`; `owned` joins the manual ones and those of the showcase. Also `useBuild(game, id)` and `useShowcase(game)`.
- Props: `GridProps { characters; owned; onOpen(id) }`, `DetailProps { character; build: Build|null; buildState: SourceState|null; owned: boolean; onToggleOwned(); showcase?: ShowcaseCharacter; characters: Character[]; ownedSet: Set<string> }`, `TierProps { tier; characters; owned; onOpen(id) }`
- The theme is applied with `document.documentElement.dataset.theme`; the `tokens.css` files use the selector `[data-theme=…]`.
- `SourceBadge`: `fresh` shows "Updated at HH:MM"; `saved` shows "Copy from <date>. <source> is not responding"; `error` shows "<source> unavailable".
- Games with `implemented: false` show "Coming soon" in place of the tabs.

- [ ] **Step 1: Failing tests:**
  - Changing the theme in Settings, `data-theme` becomes `tattico` and `setSettings({theme:"tattico"})` is called.
  - A source in the `saved` state shows a text containing "is not responding" and the date.
  - Selecting Endfield, "Coming soon" appears.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (with `window.hub` mocked in the tests). **Step 4:** PASS. Commit.

### Task 12: Cinematic theme

**Files:** Create `themes/cinematico/{CharacterGrid,CharacterDetail,TierListView}.tsx`. Modify `themes/cinematico/tokens.css`. Test `tests/renderer/theme-cinematico.test.tsx`.

**Interfaces:**
- Consumes: the props of Task 11 and the `EquipPanel` of Task 15 (inside `CharacterDetail`, when `showcase` arrives).
- Visual reference: `prototype/styles/a-cinematic.html`:
  - full-height `art` portrait with a mask on the left;
  - `radial-gradient` background with `--el`, the element's colour;
  - name in Saira Condensed 800 with `clamp(64px, 9vw, 128px)`.
- The grid shows the characters not owned with `grayscale(1)` and opacity 0.45.

- [ ] **Step 1: Failing tests:**
  - Kafka's detail with a build shows "Patience Is All You Need".
  - With `build` equal to `null` and `buildState.state === "error"`, "Build unavailable" and the link to the source appear.
  - A team with all its members owned shows "You can build it".
  - A team with missing members shows "Missing" followed by the names.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit.

### Task 13: Collection theme

Like Task 12, with reference `prototype/styles/b-collection.html`:
- 3:4 cards with a gold border for rarity 5 and purple for rarity 4;
- fixed details panel on the right;
- relics in a table.

Test `tests/renderer/theme-collezione.test.tsx`: the same 4 assertions as Task 12, plus "the card of a character with `rarity === 5` has the class `r5`".

### Task 14: Tactical theme

Like Task 12, with reference `prototype/styles/c-tactical.html`:
- frames with `clip-path` and cut corners;
- stats as bars;
- yellow striped band only in the brand.

The bars use the maximums of the prototype's `MAX` map, moved to `themes/tattico/statMax.ts`. Test `tests/renderer/theme-tattico.test.tsx`: the same 4 assertions, plus "the bar of `crit_rate` 13.7% has `width: 13.7%`".

### Task 15: Common views Codes, Account and Equipment

**Files:** Create `components/{CodesView,AccountView,EquipPanel}.tsx`. Test `tests/renderer/common-views.test.tsx`.

**Interfaces:**
- `CodesView({ codes, sources })`:
  - every code has the buttons Copy (`navigator.clipboard.writeText`) and Redeem (`hub.openExternal("https://hsr.hoyoverse.com/gift?code=" + code)`);
  - `uncertain` codes have the label "Uncertain" with the list of the disagreeing sources;
  - if the list is empty, "No active codes" appears.
- `AccountView({ game, showcase, state })`: UID field, Link button, showcase grid. Clicking a character opens `EquipPanel`.
- `EquipPanel({ character: ShowcaseCharacter, recommended: Build | null })`:
  - light cone and sets;
  - "Recommended build" with a notice when none of the sets worn appears in `recommended.sets`;
  - final stats, traces and 6 relics.
  - All 3 themes use it, with their own tokens.

- [ ] **Step 1: Failing tests:**
  - An empty list shows "No active codes".
  - An `uncertain` code shows "Uncertain".
  - Redeem calls `openExternal` with `https://hsr.hoyoverse.com/gift?code=ABC`.
  - Submitting the UID `"12"` shows "Invalid UID" without calling `linkAccount`.
  - Kafka's `EquipPanel` (fixture of Task 10) with the recommended build "Prisoner in Deep Confinement" shows the notice "Set different from the recommended build".
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit.

### Task 18: Dark themes Astral, Jade, Ruby (after 14, before 17)

**Files:** Create `themes/{astral,jade,ruby}/{tokens.css,CharacterGrid.tsx,CharacterDetail.tsx,TierListView.tsx}`. Modify `themes/index.ts`, `settings.ts` (enum `theme` + the 3 new values), `SettingsView` (theme choice). Install the @fontsource fonts: marcellus, nunito-sans, shippori-mincho, zen-kaku-gothic-new, syne, karla. Test `tests/renderer/theme-dark.test.tsx`.

**Interfaces:** same props as the themes of 12-14; token values in section 9c of the spec. Where possible the views reuse components shared by the themes of 12-14 (extract the common parts instead of copying them), changing only tokens and small details (rarity as diamonds in Ruby, jade line in Jade, gold borders in Astral).

- [ ] **Step 1: Failing tests:** choosing each theme sets `data-theme` and saves the setting; a setting saved with a new theme passes the schema; in Ruby a character not owned has the class of the dashed border; in Jade an owned one has the jade line.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit.

### Task 17: OST player (carried out after 14 and before 16)

> **Update (2026-12-22):** see the update at the end of spec section 9b. Source is chosen per game (`music.source: Partial<Record<GameId, "local" | "youtube">>`), the YouTube video is visible (min 200x200), and all six themes get a skin.

**Files:** Create `src/shared/music.ts` (official playlists per game), `src/main/music.ts` (list of local files + `music://` protocol), `src/renderer/src/components/MusicPlayer.tsx` (common logic), one skin per theme in `src/renderer/src/themes/<theme>/PlayerSkin.tsx`. Modify `settings.ts` (field `music`), `index.html` (CSP). Test `tests/main/music.test.ts`, `tests/renderer/MusicPlayer.test.tsx`.

**Interfaces:**
- `OFFICIAL_PLAYLISTS: Partial<Record<GameId, { playlistId: string; channel: string; title: string }[]>>`. Only playlists verified at the time of the task are entered (official channel of the studio: HoYoverse/HOYO-MiX, Hypergryph/Arknights, Gryphline, Neowiz, Elementa, Smilegate). If no official one is found for a game, the entry is missing and only the local folder counts.
- Settings: `music: { enabled: boolean; volume: number /*0-100*/; dir: string }`. The default of `dir` is `<user's Music folder>/GachaHub`, with subfolders `<gameId>/`, changeable from Settings.
- `listLocalTracks(dir: string, game: GameId): Promise<{ title: string; url: string }[]>`: reads mp3, flac, ogg, m4a and wav, in alphabetical order. `url` = `music://track?path=<relative>`.
- The `music://` protocol serves only files inside `dir`: a path resolved outside `dir` gives 404.
- Window.hub: `listTracks(game)`, `getMusicDir()`.

- [ ] **Step 1: Failing tests:**
  - A folder with `b.mp3`, `a.flac` and `note.txt` gives 2 tracks: first `a`, then `b`.
  - A missing folder gives `[]` without errors.
  - A path with `..` that leaves `dir` is rejected.
  - With local tracks, `MusicPlayer` uses those; without tracks and with an official playlist, it uses YouTube; without either, it shows "No music for this game".
  - Changing game changes the source; changing page does not.
- [ ] **Step 2:** FAIL. **Step 3:** Implement.
  - YouTube through the IFrame API, in a hidden iframe `https://www.youtube-nocookie.com/embed?listType=playlist&list=<id>`.
  - CSP: `frame-src https://www.youtube-nocookie.com`, `script-src` + `https://www.youtube.com`, `media-src music:`.
  - Known risk: in Electron, YouTube embeds loaded from `file://` can refuse to play with error 152/153 (missing referrer). If it happens, set the `Referer` header for the YouTube hosts with `session.webRequest.onBeforeSendHeaders`, or serve the renderer from an `app://` protocol. To be verified in a real window.
  - Volume and on/off state are saved in the settings. At start the music resumes only if `enabled` was on.
- [ ] **Step 4:** PASS, then a manual check: a local track and a YouTube playlist play in all 3 themes. Commit.

### Task 16: .exe package and final verification

**Files:** Modify `electron-builder.yml` (`win.target: portable`, `productName: Gacha Hub`).

- [ ] **Step 1:** `npm test`. Expected: all the tests pass.
- [ ] **Step 2:** `npm run build && npx electron-builder --win portable`. Expected: `dist/Gacha Hub *.exe`.
- [ ] **Step 3: Manual verification in the packaged app:**
  - First start: the HSR sources are `fresh`.
  - Tier list with images.
  - Kafka's page with the build from Prydwen.
  - Codes with at least one active code.
  - UID 700000000 linked, with Kafka's equipment visible.
  - Theme change in all 3 themes.
- [ ] **Step 4:** Disconnect the network and restart. Expected: the app starts, the badge shows "Copy from …" and the images come from the disk cache. (Review Focus 1)
- [ ] **Step 5:** Commit: `chore: windows portable build`.
