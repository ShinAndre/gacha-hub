# Gacha Hub, fase 1-2 (fondamenta + HSR): piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un `.exe` Windows che a ogni avvio aggiorna le fonti di Honkai Star Rail. Mostra tier list, personaggi con build, team e guida, codici attivi e la vetrina dell'account con l'equip completo, con 3 temi selezionabili.

**Architecture:** il processo main di Electron esegue i "provider". Ogni provider scarica una fonte, valida i dati con zod e li salva in una cache JSON. Il renderer React riceve i dati e lo stato delle fonti tramite IPC tipizzato e non fa mai richieste di rete. I 3 temi condividono dati e logica e forniscono ciascuno token CSS e 3 viste proprie: griglia personaggi, scheda personaggio, tier list.

**Tech Stack:** Electron 33+, electron-vite, React 18, TypeScript (strict), zod, cheerio (lettura HTML), vitest + @testing-library/react, electron-builder (target `portable`), @fontsource (font inclusi).

**Spec:** `docs/specs/2026-12-15-gacha-hub-design.md`

Fuori da questo piano (piani successivi): ZZZ (fase 3), Arknights (fase 4), Endfield, Browndust 2, Silver Palace, CZN (fase 5). La barra laterale mostra già tutti e 7 i giochi; quelli non implementati mostrano "In arrivo".

## Global Constraints

- Solo Windows desktop, uso personale. Nessun login, password o cookie. Nessun servizio a pagamento.
- Il renderer non fa richieste di rete: tutto passa dal main. Immagini tramite il protocollo `img://`.
- Ogni dato mostrato riporta fonte e data. Stati della fonte: `fresh` | `saved` | `error`.
- Se una fonte fallisce o non supera lo schema, la cache precedente NON va sovrascritta.
- HTTP: User-Agent `GachaHub/0.1 (uso personale)`, timeout 15 s, 2 tentativi, al massimo una richiesta alla volta per host.
- Prydwen: leggere solo le pagine HTML pubbliche. Niente `/page-data/` (risponde 410 di proposito).
- Statistiche finali HSR: somma di `attributes` e `additions` di Mihomo, senza ricalcoli.
- English only (user rule, 2026-12-22): UI copy, code, identifiers, comments, tests, docs and commit messages. Any Italian UI string quoted in the tasks below is implemented in English. Missing fields: "not listed by the source". No active codes: "No active codes".
- Link di riscatto: `https://hsr.hoyoverse.com/gift?code=<CODE>`.
- Temi: `cinematico` (Saira Condensed + Saira), `collezione` (Unbounded + Manrope), `tattico` (Chakra Petch + IBM Plex Sans). Riferimento visivo: `prototipo/stili/*.html`.
- Immagini: all'avvio si scaricano in background tutte quelle mancanti (icone, carte, ritratti grandi), poi restano in cache. Decisione dell'utente.
- Le build per personaggio si scaricano quando si apre la scheda, una volta per avvio, e poi restano in cache. È una mia scelta per non fare circa 80 richieste a Prydwen all'avvio. Tier list, personaggi e codici si aggiornano tutti all'avvio.

## Review Focus

1. Avvio senza rete o con una fonte in timeout: l'app parte, mostra la copia salvata con la sua data e l'avviso. Niente schermata vuota né crash. Test in Task 2.
2. Sito che cambia layout: il parser restituisce 0 voci o dati parziali. Lo stato diventa `error` (o `saved` se c'è cache) e la cache vecchia resta intatta. Test in Task 2 e Task 7.
3. Nomi diversi tra fonti ("Trailblazer", "March 7th (The Hunt)", "Dan Heng • Imbibitor Lunae", "Topaz & Numby"): il personaggio viene mostrato comunque, con il nome della fonte, e il mancato abbinamento finisce nel log. Test in Task 3 e Task 7.
4. UID errato, vetrina privata o Mihomo offline: messaggio chiaro, i personaggi posseduti non cambiano e l'UID salvato non viene cancellato. Test in Task 10.
5. Codice attivo per una fonte e scaduto per un'altra: viene mostrato come "incerto" con le fonti. Un codice presente solo tra gli scaduti non appare. Test in Task 9.

---

## Mappa dei file

```
package.json, electron.vite.config.ts, electron-builder.yml, tsconfig*.json, vitest.config.ts
src/shared/types.ts            tipi comuni (GameId, Character, TierList, Build, Code, Showcase, SourceState, Cached)
src/shared/schemas.ts          schemi zod corrispondenti
src/shared/names.ts            normalizeName, matchCharacter
src/shared/codes.ts            mergeCodes
src/shared/games.ts            elenco 7 giochi (id, nome, colore, implemented)
src/main/index.ts              finestra, protocollo img, avvio refresh
src/main/http.ts               fetchText / fetchJson
src/main/cache.ts              readCache / writeCache
src/main/refresh.ts            runProvider / refreshGame / refreshAll
src/main/images.ts             protocollo img:// con cache su disco
src/main/settings.ts           impostazioni (tema, uid, posseduti, fonti disattivate)
src/main/ipc.ts                handler IPC
src/preload/index.ts           API window.hub tipizzata
src/main/providers/types.ts    interfaccia Provider
src/main/providers/registry.ts provider per gioco
src/main/providers/hsr/characters.ts | tier-prydwen.ts | build-prydwen.ts | codes-hoyo.ts | codes-pocketgamer.ts | account-mihomo.ts
src/renderer/src/App.tsx, store.ts, hooks.ts
src/renderer/src/components/   Sidebar, Tabs, SourceBadge, CodesView, AccountView, EquipPanel, SettingsView
src/renderer/src/themes/<tema>/{tokens.css, CharacterGrid.tsx, CharacterDetail.tsx, TierListView.tsx}
src/renderer/src/themes/index.ts  registro temi
fixtures/hsr/                  risposte e pagine di esempio salvate
scripts/save-fixture.ts        scarica una URL in fixtures/ (solo sviluppo)
tests/...                      speculari a src/
```

---

### Task 1: Struttura del progetto e client HTTP

**Files:**
- Create: progetto electron-vite `react-ts` nella cartella `app/`, `app/src/main/http.ts`, `app/tests/main/http.test.ts`, `app/scripts/save-fixture.ts`
- Tutti i percorsi successivi sono relativi a `app/`.

**Interfaces:**
- Produces: `fetchText(url: string, opts?: { timeoutMs?: number; retries?: number }): Promise<string>`, `fetchJson<T>(url: string, opts?): Promise<T>`, `class HttpError extends Error { status?: number; url: string }`

- [ ] **Step 1:** `git init` nella cartella principale. Poi `npm create @quick-start/electron@latest app -- --template react-ts`, quindi installare `zod cheerio` e, come dipendenze di sviluppo, `vitest @testing-library/react @testing-library/jest-dom jsdom tsx`. Aggiungere lo script `"test": "vitest run"`.
- [ ] **Step 2: Test che fallisce** in `tests/main/http.test.ts`, con `global.fetch` simulato tramite `vi.fn`:
  - `sends user agent`: l'header `User-Agent` vale `GachaHub/0.1 (uso personale)`.
  - `retries twice then throws HttpError`: con fetch che risponde 503, ci sono 3 chiamate in totale, poi un errore `HttpError` con `status === 503`.
  - `times out`: fetch che non risponde mai e `timeoutMs: 50` producono un errore `HttpError` con un messaggio che contiene `timeout`.
  - `serializes per host`: due chiamate in contemporanea allo stesso host non si sovrappongono (il contatore di chiamate in corso non supera mai 1).
- [ ] **Step 3:** `npm test -- http`. Atteso: FAIL (modulo mancante).
- [ ] **Step 4:** Implementare `src/main/http.ts`: `AbortController` per il timeout, coda di promesse per host (`Map<string, Promise>`), nuovo tentativo solo su errore di rete o status ≥ 500.
- [ ] **Step 5:** `npm test -- http`. Atteso: PASS.
- [ ] **Step 6:** `scripts/save-fixture.ts <url> <percorso>` usa `fetchText` e scrive il risultato in `fixtures/`. Si esegue con `npx tsx`.
- [ ] **Step 7:** `npm run dev` apre la finestra vuota. Commit: `chore: scaffold electron app and http client`.

### Task 2: Tipi comuni, cache e motore di aggiornamento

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
  (`Showcase` è definito in Task 10.)
- Produces (`games.ts`): `GAMES: { id: GameId; name: string; color: string; implemented: boolean }[]`, con l'ordine e i nomi della spec. Solo `hsr` ha `implemented: true`.
- Produces (`providers/types.ts`): `interface Provider<T> { id: string; game: GameId; kind: SourceKind; label: string; sourceUrl: string; schema: z.ZodType<T>; fetch(): Promise<T> }`
- Produces (`cache.ts`): `readCache<T>(dir: string, id: string): Promise<Cached<T> | null>`, `writeCache<T>(dir: string, c: Cached<T>): Promise<void>`. Scrittura atomica: prima un file temporaneo, poi rinomina.
- Produces (`refresh.ts`): `runProvider<T>(p: Provider<T>, cacheDir: string, now?: () => Date): Promise<{ state: SourceState; data: T | null }>`, `refreshGame(game: GameId, providers: Provider<unknown>[], cacheDir: string, onUpdate: (s: SourceState, data: unknown) => void): Promise<void>`, `refreshAll(order: GameId[], …)`: prima il gioco aperto, poi gli altri.

- [ ] **Step 1: Test che falliscono** in `refresh.test.ts`, con un provider finto e una cartella temporanea:
  - `fresh on success`: stato `fresh`, la cache viene scritta e `fetchedAt` corrisponde a `now()`.
  - `saved when fetch throws and cache exists`: stato `saved`, `fetchedAt` è quello della cache, `error` è valorizzato e i dati sono quelli della cache. (Review Focus 1)
  - `error when fetch throws and no cache`: stato `error`, dati `null`.
  - `schema failure does not overwrite cache`: il provider restituisce `{entries: []}` con uno schema che richiede `.min(1)`, quindi lo stato è `saved` e il file di cache resta identico byte per byte. (Review Focus 2)
  - `refreshAll orders current game first`: con l'ordine `["zzz","hsr"]` e il gioco corrente `hsr`, il primo `onUpdate` riguarda un provider di `hsr`.
- [ ] **Step 2:** `npm test -- refresh cache`. Atteso: FAIL.
- [ ] **Step 3:** Implementare `cache.ts`, `refresh.ts`, `schemas.ts` (uno schema zod per ogni tipo; `TierList` e la lista dei personaggi richiedono `.min(1)`) e `games.ts`.
- [ ] **Step 4:** `npm test`. Atteso: PASS. Commit: `feat: cache and refresh engine with source states`.

### Task 3: Abbinamento dei nomi

**Files:** Create `src/shared/names.ts`. Test `tests/shared/names.test.ts`.

**Interfaces:**
- Produces: `normalizeName(s: string): string`, `matchCharacter(name: string, chars: Character[], aliases?: Record<string,string>): Character | null`, `HSR_ALIASES: Record<string,string>`

- [ ] **Step 1: Test che falliscono:**
  - `normalizeName("Dan Heng • Imbibitor Lunae") === "danhengimbibitorlunae"` e `normalizeName("Topaz & Numby") === "topaznumby"`.
  - `matchCharacter("Kafka", chars)?.id === "1005"`.
  - Con l'alias `{"imbibitorlunae":"danhengimbibitorlunae"}`: `matchCharacter("Imbibitor Lunae", chars, aliases)` trova il personaggio giusto.
  - `matchCharacter("Personaggio Inesistente", chars) === null`. (Review Focus 3)
- [ ] **Step 2:** Eseguire il test. Atteso: FAIL.
- [ ] **Step 3:** Implementare: minuscolo, NFD senza segni diacritici, rimozione di tutto ciò che non è `[a-z0-9]`, poi ricerca diretta e infine ricerca tramite alias. `HSR_ALIASES` parte con le varianti del Trailblazer e di March 7th scoperte nella fixture di Task 7.
- [ ] **Step 4:** Eseguire il test. Atteso: PASS. Commit.

### Task 4: Immagini con cache su disco

**Files:** Create `src/main/images.ts`. Modify `src/main/index.ts`. Test `tests/main/images.test.ts`.

**Interfaces:**
- Produces: `toImgUrl(remote: string): string`, che restituisce `img://cache/<sha1>.<ext>?src=<encodeURIComponent(remote)>`; `registerImageProtocol(cacheDir: string): void`; `resolveImage(cacheDir, remote, fetchBuf): Promise<{ path: string; fromCache: boolean }>`; `prefetchImages(cacheDir: string, remotes: string[], fetchBuf, onProgress?: (done: number, total: number) => void): Promise<{ downloaded: number; failed: number }>`, che scarica in background solo le immagini non ancora in cache, una alla volta per host.
- Consumes: `fetchText` non va bene per i binari. Aggiungere `fetchBuffer(url, opts): Promise<Buffer>` a `http.ts`, con le stesse regole.

- [ ] **Step 1: Test che falliscono:**
  - `downloads once`: due chiamate a `resolveImage` con la stessa URL producono una sola chiamata a `fetchBuf`, e la seconda restituisce `fromCache === true`.
  - `rejects non-https`: con `http://…` o `file://…` viene lanciato un errore.
  - `prefetch skips cached and survives failures`: su 3 URL, di cui 1 già in cache e 1 che fallisce, il risultato è `{downloaded: 1, failed: 1}`, senza eccezioni.
- [ ] **Step 2:** Eseguire il test. Atteso: FAIL.
- [ ] **Step 3:** Implementare con `protocol.handle("img", …)`, registrato come privilegiato (`secure`, `supportFetchAPI`) prima di `app.whenReady`. Se il download fallisce e il file non è in cache, rispondere 404: il renderer mostra il segnaposto.
- [ ] **Step 4:** Eseguire il test. Atteso: PASS. Commit.

### Task 5: Impostazioni, IPC e preload

**Files:** Create `src/main/settings.ts`, `src/main/ipc.ts`, `src/preload/index.ts`, `src/renderer/src/store.ts`. Test `tests/main/settings.test.ts`.

**Interfaces:**
- Produces (`settings.ts`):
  ```ts
  interface Settings { theme: "cinematico"|"collezione"|"tattico"; uid: Partial<Record<GameId,string>>; owned: Partial<Record<GameId,string[]>>; disabledProviders: string[]; lastGame: GameId }
  loadSettings(file: string): Promise<Settings>; saveSettings(file: string, s: Settings): Promise<void>; DEFAULT_SETTINGS: Settings
  ```
  Default: tema `cinematico`, gioco `hsr`. Un file corrotto o mancante restituisce i default senza errori.
- Produces (preload, `window.hub`): `getSettings(): Promise<Settings>`, `setSettings(patch: Partial<Settings>): Promise<Settings>`, `onSource(cb: (s: SourceState, data: unknown) => void): () => void`, `refreshAll(): Promise<void>`, `getBuild(game: GameId, characterId: string): Promise<{ state: SourceState; data: Build | null }>`, `linkAccount(game: GameId, uid: string): Promise<{ state: SourceState; data: Showcase | null }>`, `openExternal(url: string): Promise<void>` (solo `https://`), `clearCache(): Promise<void>`
- Produces (`store.ts`): store React (useSyncExternalStore) con `sources: Record<string, SourceState>` e `data: Record<string, unknown>` per providerId, più `settings`.

- [ ] **Step 1: Test che falliscono:** un file JSON non valido restituisce `DEFAULT_SETTINGS`; dopo salvataggio e caricamento i dati sono identici; `openExternal("file:///c:/x")` viene rifiutato; `refreshAll` salta i provider in `disabledProviders` (lo stato di quella fonte non viene emesso).
- [ ] **Step 2:** Eseguire il test. Atteso: FAIL.
- [ ] **Step 3:** Implementare. In `index.ts`, all'avvio: `refreshAll` con il gioco corrente uguale a `settings.lastGame`, eventi verso il renderer, `contextIsolation: true` e `nodeIntegration: false`.
- [ ] **Step 4:** Eseguire il test. Atteso: PASS. Commit.

### Task 6: Provider personaggi HSR (StarRailRes)

**Files:** Create `src/main/providers/hsr/characters.ts`, `src/main/providers/registry.ts`, `fixtures/hsr/characters.json` (salvato con save-fixture). Test `tests/providers/hsr/characters.test.ts`.

**Interfaces:**
- Consumes: `Provider`, `fetchJson`, `toImgUrl`
- Produces: `hsrCharacters: Provider<Character[]>` con id `hsr.characters`. Legge `https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_new/en/characters.json`. Per ogni voce `icon = SRH + "icon/character/{id}.png"` e `art = SRH + "image/character_preview/{id}.png"`; `element` e `path` arrivano dai campi della fonte. Se esiste `parseCharacters(json): Character[]`, il provider lo usa.
- Produces: `providersFor(game: GameId): Provider<unknown>[]`
- Dopo un aggiornamento riuscito di `hsr.characters`, `index.ts` chiama `prefetchImages` con `icon` e `art` di tutti i personaggi, più `image/character_portrait/{id}.png` (il ritratto grande del tema Cinematico). È una decisione dell'utente: tutte le immagini si scaricano all'avvio. Basta solo la prima volta, poi restano in cache. La barra laterale mostra "Immagini: X/Y" finché non finisce.

- [ ] **Step 1: Test che falliscono** (sulla fixture): `parseCharacters` restituisce più di 50 voci; quella con `id === "1005"` ha `name === "Kafka"`, `rarity === 5` e un'icona che finisce con `icon/character/1005.png`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementare. **Step 4:** PASS. Commit.

### Task 7: Tier list HSR da Game8 + Beebom (rifatto il 2026-12-17)

> Prydwen risponde 403 (Cloudflare) all'User-Agent onesto e non lo aggiriamo. Decisione dell'utente: i dati vengono da Game8; nell'interfaccia ci sarà un pulsante "Apri su Prydwen" che apre `https://www.prydwen.gg/star-rail/tier-list` nel browser di sistema (Task 11). Il commit 0299ac7 (parser Prydwen, alias) resta come riferimento: `HSR_ALIASES` e `NAME_OVERRIDES` si tengono, `tier-prydwen.ts` si rimuove insieme alla sua voce nel registro.

**Regole sulle fonti** (approvate dall'utente, valgono per tutti i giochi):
- Ogni `TierList` riporta `sourceUpdated?: string` (data ISO letta dalla pagina: JSON-LD `dateModified` oppure "Last updated on: …"/"Updated: …") e `version?: string` (es. "4.7", se la pagina la dichiara).
- `stale`: la UI lo mostra se `sourceUpdated` è più vecchio di 30 giorni rispetto a `now`. Il calcolo va in `src/shared/freshness.ts`, `isStale(sourceUpdated, now)`, ed è riusato dai codici.
- Due fonti dove esistono: la UI affianca i tier e segnala un personaggio con disaccordo ≥ 2 livelli.
- Controllo di plausibilità: meno di 20 voci, o nessun tier riconosciuto, è un errore; la cache non si tocca.
- Personaggi in `hsr.characters` senza voce nella tier list → "non ancora valutato" (lo calcola la UI).

**Files:** Create `src/main/providers/hsr/tier-game8.ts`, `src/main/providers/hsr/tier-beebom.ts`, `src/shared/freshness.ts`, fixtures `fixtures/hsr/game8-tier.html`, `fixtures/hsr/beebom-tier.html`. Modify `types.ts`/`schemas.ts` (campi sopra), `registry.ts`. Delete `tier-prydwen.ts` e il suo test. Test `tests/providers/hsr/tier-game8.test.ts`, `tier-beebom.test.ts`, `tests/shared/freshness.test.ts`.

**Interfaces:**
- `parseGame8Tier(html): TierList`, `hsrTierGame8: Provider<TierList>` id `hsr.tier.game8`, URL `https://game8.co/games/Honkai-Star-Rail/archives/409604`.
- `parseBeebomTier(html): TierList`, `hsrTierBeebom: Provider<TierList>` id `hsr.tier.beebom`, URL `https://beebom.com/honkai-star-rail-character-tier-list/`.
- `isStale(sourceUpdated: string | undefined, now: string, days = 30): boolean` (senza data → `false`, la UI mostra "data non indicata dalla fonte").

- [ ] **Step 1:** salvare le due fixture con `scripts/save-fixture.ts` (UA onesto; se una risponde 403, quella fonte si scarta e si segnala).
- [ ] **Step 2: Test che falliscono**, per ciascuna fixture:
  - almeno 1 modalità e almeno 20 voci; ogni `tier` è tra quelli dichiarati dalla pagina; c'è `"Kafka"`; nessun `sourceName` vuoto;
  - `sourceUpdated` è una data ISO valida; Game8: `version` non vuota se il titolo la contiene;
  - ogni `sourceName` trova un personaggio con `matchCharacter(…, parseCharacters(fixture), HSR_ALIASES)`; per i mancati si aggiungono alias, oppure (solo se il personaggio manca davvero da StarRailRes) un'allowlist commentata;
  - `parse…("<html></html>")` lancia;
  - `isStale`: 31 giorni → true, 29 → false, undefined → false.
- [ ] **Step 3:** FAIL. **Step 4:** implementare con cheerio. **Step 5:** PASS, suite completa, commit.

### Task 8: Build, team e guida HSR da Game8 (alla richiesta)

**Files:** Create `src/main/providers/hsr/build-game8.ts`, fixtures `fixtures/hsr/game8-builds-index.html`, `fixtures/hsr/game8-kafka.html`. Modify `src/main/ipc.ts` (`getBuild`, oggi stub). Test `tests/providers/hsr/build-game8.test.ts`.

**Interfaces:**
- L'indice `https://game8.co/games/Honkai-Star-Rail/archives/633162` elenca le pagine build per personaggio: `parseGame8BuildIndex(html): Record<string /*sourceName*/, string /*url*/>` (provider `hsr.buildindex.game8`, aggiornato a ogni avvio come le altre fonti).
- `parseGame8Build(html, characterId, url): Build` con `sourceUpdated?` come sopra.
- `getBuild(game, characterId)`: valida `game` (GameId noto) e `characterId` (esistente in `hsr.characters`), trova l'URL tramite indice + `matchCharacter(…, HSR_ALIASES)`, scarica al massimo una volta per avvio per personaggio (`Set` in memoria), poi cache. Personaggio senza pagina → stato error "Build non disponibile su Game8".

- [ ] **Step 1:** salvare le fixture dell'indice e della pagina di Kafka.
- [ ] **Step 2: Test che falliscono:**
  - l'indice contiene una voce che abbina Kafka (1005);
  - `weapons` contiene `"Patience Is All You Need"`; `sets.length >= 1`; `mainStats` ha almeno Body, Feet, Planar Sphere e Link Rope (etichette come sulla pagina); `teams.length >= 1`; `summary` non vuoto e < 600 caratteri; `sourceUpdated` data ISO;
  - HTML senza sezione build: campi vuoti/null, nessuna eccezione (UI: "non indicato dalla fonte");
  - `getBuild` con `characterId` sconosciuto → error senza rete; seconda chiamata nello stesso avvio non rifà la richiesta.
- [ ] **Step 3:** FAIL. **Step 4:** implementare. **Step 5:** PASS, suite completa, commit.

### Task 9: Codici HSR (hoyo-codes + PocketGamer) e unione

**Files:** Create `src/main/providers/hsr/codes-hoyo.ts`, `src/main/providers/hsr/codes-pocketgamer.ts`, `src/shared/codes.ts`, `fixtures/hsr/hoyo-codes.json`, `fixtures/hsr/pocketgamer-codes.html`. Test `tests/shared/codes.test.ts`, `tests/providers/hsr/codes.test.ts`.

**Interfaces:**
- Produces: `interface CodeReport { source: string; active: { code: string; rewards: string }[]; expired: string[] }`, `hsrCodesHoyo: Provider<CodeReport>` (id `hsr.codes.hoyo`, URL `https://hoyo-codes.seria.moe/codes?game=hkrpg`, dove `status === "OK"` è attivo e il resto scaduto), `hsrCodesPocketgamer: Provider<CodeReport>` (id `hsr.codes.pocketgamer`, URL `https://www.pocketgamer.com/honkai-star-rail/codes/`), `mergeCodes(reports: CodeReport[], now: string): Code[]`
- Regola di `mergeCodes`:
  - Il confronto tra codici ignora maiuscole e minuscole.
  - Un codice è `active` se è attivo in almeno una fonte e scaduto in nessuna.
  - È `uncertain` se è attivo in una fonte e scaduto in un'altra.
  - Se è solo scaduto viene escluso.
  - Per le ricompense vale la descrizione più lunga.
  - Ordine: prima gli `active`, poi gli `uncertain`.

- [ ] **Step 1: Test che falliscono** (`codes.test.ts`):
  - A attivo in hoyo e assente in PocketGamer: risulta `active`.
  - `STARRAILGIFT` attivo in hoyo e scaduto in PocketGamer: risulta `uncertain`, con `seenExpiredIn` uguale a `["PocketGamer"]`. (Review Focus 5)
  - Un codice solo scaduto non compare.
  - `"abc"` e `"ABC"` producono una sola voce.
- [ ] **Step 2:** Test dei parser sulle fixture: hoyo produce almeno un codice attivo; PocketGamer produce `active` e `expired` come array; un HTML vuoto produce un errore.
- [ ] **Step 3:** FAIL. **Step 4:** Implementare. **Step 5:** PASS. Commit.

### Task 10: Account HSR (Mihomo) e possesso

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
- Produces: `parseMihomo(json: unknown, uid: string): Showcase`. URL: `https://api.mihomo.me/sr_info_parsed/<uid>?lang=en`; i percorsi delle icone si risolvono rispetto a StarRailRes. `finalStats` raggruppa per `field` la somma di `attributes` e `additions`. I set mantengono il `num` massimo per nome. `skills` include solo quelle con `max_level > 1`.
- Produces: `mergeOwned(manual: string[], showcase: Showcase | null): string[]`, che restituisce l'unione degli id senza duplicati.
- `linkAccount`:
  - valida l'UID con `/^\d{9,10}$/`;
  - in caso di successo salva l'UID e aggiunge gli id della vetrina a `owned.hsr`;
  - in caso di errore lascia invariati `uid` e `owned`.

- [ ] **Step 1: Salvare la fixture.** Copiare `../prototipo/mihomo-700000000.json` (risposta reale salvata il 2026-12-15) in `fixtures/hsr/mihomo-700000000.json`.
- [ ] **Step 2: Test che falliscono:**
  - `nickname === "TestPlayer"` e `level === 69`.
  - 6 personaggi.
  - Kafka (`"1005"`):
    - `lightCone.name === "Patience Is All You Need"`, `relics.length === 6`;
    - `sets` contiene `{name:"Band of Sizzling Thunder", num:4}`;
    - lo stat `crit_rate` ha `display` uguale a `"13.7%"` e lo stat `hp` ha `display` uguale a `"3450"`.
  - `linkAccount` con `"abc"` restituisce lo stato `error` e lascia invariate le impostazioni.
  - Se Mihomo risponde 404 (fetch simulato), lo stato è `error`, `owned` resta invariato e l'UID precedente resta salvato. (Review Focus 4)
  - `mergeOwned(["1102"], showcase)` contiene `"1102"` e `"1005"` senza duplicati.
- [ ] **Step 3:** FAIL. **Step 4:** Implementare. **Step 5:** PASS. Commit.

### Task 11: Guscio dell'interfaccia, temi e impostazioni

**Files:** Create `src/renderer/src/App.tsx`, `hooks.ts`, `components/{Sidebar,Tabs,SourceBadge,SettingsView}.tsx`, `themes/index.ts`, `themes/{cinematico,collezione,tattico}/tokens.css`. Installare `@fontsource/saira-condensed @fontsource/saira @fontsource/unbounded @fontsource/manrope @fontsource/chakra-petch @fontsource/ibm-plex-sans`. Test `tests/renderer/shell.test.tsx`.

**Interfaces:**
- Produces (`themes/index.ts`):
  ```ts
  interface ThemeViews { CharacterGrid: FC<GridProps>; CharacterDetail: FC<DetailProps>; TierListView: FC<TierProps> }
  const THEMES: Record<Settings["theme"], { label: string; views: ThemeViews }>
  ```
  Finché le Task 12-14 non sono pronte, le viste sono dei segnaposto.
- Produces (`hooks.ts`): `useGameData(game)` restituisce `{ characters: Character[]; tier: TierList | null; codes: Code[]; owned: Set<string>; sources: SourceState[] }`. `codes` è il risultato di `mergeCodes`; `owned` unisce quelli manuali e quelli della vetrina. Inoltre `useBuild(game, id)` e `useShowcase(game)`.
- Props: `GridProps { characters; owned; onOpen(id) }`, `DetailProps { character; build: Build|null; buildState: SourceState|null; owned: boolean; onToggleOwned(); showcase?: ShowcaseCharacter; characters: Character[]; ownedSet: Set<string> }`, `TierProps { tier; characters; owned; onOpen(id) }`
- Il tema si applica con `document.documentElement.dataset.theme`; i `tokens.css` usano il selettore `[data-theme=…]`.
- `SourceBadge`: `fresh` mostra "Aggiornato alle HH:MM"; `saved` mostra "Copia del <data>. <fonte> non risponde"; `error` mostra "<fonte> non disponibile".
- I giochi con `implemented: false` mostrano "In arrivo" al posto delle schede.

- [ ] **Step 1: Test che falliscono:**
  - Cambiando il tema nelle Impostazioni, `data-theme` diventa `tattico` e viene chiamato `setSettings({theme:"tattico"})`.
  - Una fonte in stato `saved` mostra un testo che contiene "non risponde" e la data.
  - Selezionando Endfield compare "In arrivo".
- [ ] **Step 2:** FAIL. **Step 3:** Implementare (con `window.hub` simulato nei test). **Step 4:** PASS. Commit.

### Task 12: Tema Cinematico

**Files:** Create `themes/cinematico/{CharacterGrid,CharacterDetail,TierListView}.tsx`. Modify `themes/cinematico/tokens.css`. Test `tests/renderer/theme-cinematico.test.tsx`.

**Interfaces:**
- Consumes: le props della Task 11 e `EquipPanel` della Task 15 (dentro `CharacterDetail`, quando arriva `showcase`).
- Riferimento visivo: `prototipo/stili/a-cinematico.html`:
  - ritratto `art` a tutta altezza con maschera a sinistra;
  - sfondo `radial-gradient` con `--el`, il colore dell'elemento;
  - nome in Saira Condensed 800 con `clamp(64px, 9vw, 128px)`.
- La griglia mostra i personaggi non posseduti con `grayscale(1)` e opacità 0.45.

- [ ] **Step 1: Test che falliscono:**
  - Il dettaglio di Kafka con build mostra "Patience Is All You Need".
  - Con `build` uguale a `null` e `buildState.state === "error"` compare "Build non disponibile" e il link alla fonte.
  - Un team con tutti i membri posseduti mostra "Puoi formarlo".
  - Un team con membri mancanti mostra "Ti mancano" seguito dai nomi.
- [ ] **Step 2:** FAIL. **Step 3:** Implementare. **Step 4:** PASS. Commit.

### Task 13: Tema Collezione

Come la Task 12, con riferimento `prototipo/stili/b-collezione.html`:
- carte 3:4 con bordo oro per rarità 5 e viola per rarità 4;
- pannello dettagli fisso a destra;
- reliquie in tabella.

Test `tests/renderer/theme-collezione.test.tsx`: stesse 4 asserzioni della Task 12, più "la carta di un personaggio con `rarity === 5` ha la classe `r5`".

### Task 14: Tema Tattico

Come la Task 12, con riferimento `prototipo/stili/c-tattico.html`:
- cornici con `clip-path` ad angoli tagliati;
- statistiche come barre;
- fascia a strisce gialle solo nel marchio.

Le barre usano i massimi della mappa `MAX` del prototipo, spostati in `themes/tattico/statMax.ts`. Test `tests/renderer/theme-tattico.test.tsx`: stesse 4 asserzioni, più "la barra di `crit_rate` 13.7% ha `width: 13.7%`".

### Task 15: Viste comuni Codici, Account e Equip

**Files:** Create `components/{CodesView,AccountView,EquipPanel}.tsx`. Test `tests/renderer/common-views.test.tsx`.

**Interfaces:**
- `CodesView({ codes, sources })`:
  - ogni codice ha i tasti Copia (`navigator.clipboard.writeText`) e Riscatta (`hub.openExternal("https://hsr.hoyoverse.com/gift?code=" + code)`);
  - i codici `uncertain` hanno l'etichetta "Incerto" con l'elenco delle fonti in disaccordo;
  - se la lista è vuota compare "Nessun codice attivo".
- `AccountView({ game, showcase, state })`: campo UID, tasto Collega, griglia della vetrina. Cliccando un personaggio si apre `EquipPanel`.
- `EquipPanel({ character: ShowcaseCharacter, recommended: Build | null })`:
  - cono di luce e set;
  - "Build consigliata" con un avviso quando nessuno dei set indossati compare in `recommended.sets`;
  - statistiche finali, tracce e 6 reliquie.
  - Tutti e 3 i temi lo usano, con i propri token.

- [ ] **Step 1: Test che falliscono:**
  - Una lista vuota mostra "Nessun codice attivo".
  - Un codice `uncertain` mostra "Incerto".
  - Riscatta chiama `openExternal` con `https://hsr.hoyoverse.com/gift?code=ABC`.
  - Inviare l'UID `"12"` mostra "UID non valido" senza chiamare `linkAccount`.
  - `EquipPanel` di Kafka (fixture della Task 10) con la build consigliata "Prisoner in Deep Confinement" mostra l'avviso "Set diverso dalla build consigliata".
- [ ] **Step 2:** FAIL. **Step 3:** Implementare. **Step 4:** PASS. Commit.

### Task 18: Temi scuri Astrale, Giada, Rubino (dopo il 14, prima del 17)

**Files:** Create `themes/{astrale,giada,rubino}/{tokens.css,CharacterGrid.tsx,CharacterDetail.tsx,TierListView.tsx}`. Modify `themes/index.ts`, `settings.ts` (enum `theme` + i 3 nuovi valori), `SettingsView` (scelta tema). Installare i font @fontsource: marcellus, nunito-sans, shippori-mincho, zen-kaku-gothic-new, syne, karla. Test `tests/renderer/theme-dark.test.tsx`.

**Interfaces:** stesse props dei temi 12-14; valori dei token nella sezione 9c della spec. Dove possibile le viste riusano componenti condivisi dai temi 12-14 (estrarre le parti comuni invece di copiarle), cambiando solo token e piccoli dettagli (rarità a rombi in Rubino, linea giada in Giada, bordi oro in Astrale).

- [ ] **Step 1: Test che falliscono:** scegliere ciascun tema imposta `data-theme` e salva l'impostazione; un'impostazione salvata con un tema nuovo supera lo schema; in Rubino un personaggio non posseduto ha la classe del bordo tratteggiato; in Giada un posseduto ha la linea giada.
- [ ] **Step 2:** FAIL. **Step 3:** Implementare. **Step 4:** PASS. Commit.

### Task 17: Lettore OST (si esegue dopo il 14 e prima del 16)

> **Update (2026-12-22):** see the update at the end of spec section 9b. Source is chosen per game (`music.source: Partial<Record<GameId, "local" | "youtube">>`), the YouTube video is visible (min 200x200), and all six themes get a skin.

**Files:** Create `src/shared/music.ts` (playlist ufficiali per gioco), `src/main/music.ts` (elenco file locali + protocollo `music://`), `src/renderer/src/components/MusicPlayer.tsx` (logica comune), una pelle per tema in `src/renderer/src/themes/<tema>/PlayerSkin.tsx`. Modify `settings.ts` (campo `music`), `index.html` (CSP). Test `tests/main/music.test.ts`, `tests/renderer/MusicPlayer.test.tsx`.

**Interfaces:**
- `OFFICIAL_PLAYLISTS: Partial<Record<GameId, { playlistId: string; channel: string; title: string }[]>>`. Si inseriscono solo playlist verificate al momento del task (canale ufficiale dello studio: HoYoverse/HOYO-MiX, Hypergryph/Arknights, Gryphline, Neowiz, Elementa, Smilegate). Se per un gioco non se ne trova una ufficiale, la voce manca e vale solo la cartella locale.
- Settings: `music: { enabled: boolean; volume: number /*0-100*/; dir: string }`. Il default di `dir` è `<Musica dell'utente>/GachaHub`, con sottocartelle `<gameId>/` modificabili da Impostazioni.
- `listLocalTracks(dir: string, game: GameId): Promise<{ title: string; url: string }[]>`: legge mp3, flac, ogg, m4a e wav, in ordine alfabetico. `url` = `music://track?path=<relativo>`.
- Il protocollo `music://` serve solo file dentro `dir`: un percorso risolto fuori da `dir` dà 404.
- Window.hub: `listTracks(game)`, `getMusicDir()`.

- [ ] **Step 1: Test che falliscono:**
  - Una cartella con `b.mp3`, `a.flac` e `note.txt` dà 2 tracce: prima `a`, poi `b`.
  - Una cartella mancante dà `[]` senza errori.
  - Un percorso con `..` che esce da `dir` viene rifiutato.
  - Con tracce locali, `MusicPlayer` usa quelle; senza tracce e con una playlist ufficiale, usa YouTube; senza nessuna delle due, mostra "Nessuna musica per questo gioco".
  - Cambiare gioco cambia la sorgente; cambiare pagina no.
- [ ] **Step 2:** FAIL. **Step 3:** Implementare.
  - YouTube tramite IFrame API, in un iframe nascosto `https://www.youtube-nocookie.com/embed?listType=playlist&list=<id>`.
  - CSP: `frame-src https://www.youtube-nocookie.com`, `script-src` + `https://www.youtube.com`, `media-src music:`.
  - Rischio noto: in Electron, gli embed YouTube caricati da `file://` possono rifiutarsi con errore 152/153 (manca il referrer). Se succede, si imposta l'header `Referer` per gli host YouTube con `session.webRequest.onBeforeSendHeaders`, oppure si serve il renderer da un protocollo `app://`. Va verificato in una finestra vera.
  - Volume e stato on/off si salvano nelle impostazioni. All'avvio la musica riparte solo se `enabled` era attivo.
- [ ] **Step 4:** PASS, poi prova a mano: una traccia locale e una playlist YouTube suonano in tutti e 3 i temi. Commit.

### Task 16: Pacchetto .exe e verifica finale

**Files:** Modify `electron-builder.yml` (`win.target: portable`, `productName: Gacha Hub`).

- [ ] **Step 1:** `npm test`. Atteso: tutti i test passano.
- [ ] **Step 2:** `npm run build && npx electron-builder --win portable`. Atteso: `dist/Gacha Hub *.exe`.
- [ ] **Step 3: Verifica manuale nell'app impacchettata:**
  - Primo avvio: le fonti HSR risultano `fresh`.
  - Tier list con immagini.
  - Scheda di Kafka con la build da Prydwen.
  - Codici con almeno un codice attivo.
  - UID 700000000 collegato, con l'equip di Kafka visibile.
  - Cambio di tema in tutti e 3 i temi.
- [ ] **Step 4:** Scollegare la rete e riavviare. Atteso: l'app parte, il badge mostra "Copia del …" e le immagini arrivano dalla cache su disco. (Review Focus 1)
- [ ] **Step 5:** Commit: `chore: windows portable build`.
