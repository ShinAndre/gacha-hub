# Gacha Hub: documento di progetto

> **Language (user rule, 2026-12-22):** the app and everything in this repository is written in English only. This overrides any mention of Italian copy below. New theme ids are English: `astral` (Astrale), `jade` (Giada), `ruby` (Rubino).

Data: 2026-12-15. Stato: in attesa di approvazione.

## 1. Intento

Un programma per PC Windows, solo per uso personale, che raccoglie in un posto solo tutto quello che serve per 7 gacha:

- Honkai Star Rail (HSR)
- Zenless Zone Zero (ZZZ)
- Arknights (AK)
- Arknights: Endfield (EF)
- Browndust 2 (BD2)
- Silver Palace (SP)
- Chaos Zero Nightmare (CZN)

Per ogni gioco l'app mostra tier list, build, team e guide dei personaggi, i codici da riscattare (solo se attivi) e i personaggi del proprio account.

Il requisito centrale è che i dati siano sempre "live": a ogni apertura l'app riscarica tutto dalle fonti. Non deve mai mostrare dati vecchi senza dirlo.

## 2. Obiettivi, non obiettivi, anti-obiettivi

**Obiettivi**

- A ogni avvio, aggiornare tutte le fonti di tutti i giochi. Prima il gioco aperto, gli altri in background.
- Usare le immagini ufficiali dei personaggi (icone, ritratti, splash) in tutta l'interfaccia.
- Account HSR e ZZZ tramite UID: personaggi in vetrina con equip completo (arma o cono di luce, reliquie o dischi con statistiche principali e secondarie, set attivi, statistiche finali, tracce o abilità).
- Personaggi posseduti segnati a mano per tutti i giochi. Per HSR e ZZZ si aggiungono in automatico quelli letti dalla vetrina.
- Team consigliati con l'indicazione "puoi formarlo" oppure "ti mancano X, Y".
- 3 temi grafici selezionabili: Cinematico, Collezione, Tattico.

**Non obiettivi**

- Versione per telefono o pubblicazione per altri.
- Login, password o cookie HoYoLAB. Decisione esplicita dell'utente: nessuna credenziale.
- Servizi a pagamento, chiavi API o Claude dentro l'app.
- Riscatto automatico dei codici: l'app copia il codice e apre la pagina ufficiale.

**Anti-obiettivi** (l'app fallisce anche se "funziona")

- Mostrare dati vecchi come se fossero freschi. Ogni blocco di dati riporta fonte e data. Se una fonte non risponde, compare un avviso e la copia salvata con la sua data.
- Inventare o "unire" tier list e build. Ogni tier list appartiene a una fonte, e se le fonti non concordano lo si mostra.
- Mostrare dati a metà da un lettore di siti rotto. Se i dati letti non superano il controllo di forma, la fonte risulta "non disponibile".
- Mostrare codici scaduti come attivi senza segnalarlo.

## 3. Vincoli

- Solo Windows desktop, un solo utente, uso personale non commerciale.
- Solo fonti gratuite e pubbliche. Le immagini ufficiali sono usate solo in locale, per uso privato.
- I siti della community cambiano layout: ogni lettore di siti deve essere isolato, testato su pagine di esempio salvate e facile da riparare.
- Rispetto per le fonti: al massimo un download per fonte per avvio (più il tasto "aggiorna"), User-Agent riconoscibile, nessun download in parallelo massiccio verso lo stesso sito.

## 4. Approcci considerati

| Approccio | Pro | Contro | Esito |
|---|---|---|---|
| A. App web installabile + server gratuito (Cloudflare) | Telefono e PC | Server da mantenere, blocchi CORS da aggirare | Scartato: l'utente usa solo il PC |
| B. Contenuti cercati da Claude a ogni avvio | Copre ogni gioco | A pagamento, lento, può sbagliare | Scartato: niente servizi a pagamento |
| C. Programma desktop (Electron) che scarica tutto direttamente | Niente server, niente CORS, cache locale, offline | Solo PC | **Scelto** |

## 5. Architettura

- **Electron + React + TypeScript**, costruito con electron-vite. Pacchetto finale: un `.exe` per Windows (electron-builder).
- **Processo principale (main):** fa tutti i download, attraverso dei "fornitori" (provider). Ogni provider:
  - legge una fonte, per esempio "tier list HSR da Prydwen";
  - restituisce dati in un formato comune;
  - li valida con zod.
- **Cache locale** nella cartella dati dell'app:
  - un file JSON per provider, con `fetchedAt` e `sourceUrl`;
  - le immagini salvate su disco al primo download e servite tramite un protocollo interno (`img://`), così l'app resta veloce e funziona anche offline. All'avvio si scaricano in background tutte le immagini mancanti, compresi i ritratti grandi (decisione dell'utente).
- **Interfaccia (renderer):** riceve i dati dal processo principale tramite IPC tipizzato. Non fa mai richieste di rete da sola.
- **Stato di ogni fonte:**
  - `fresca`: scaricata in questo avvio;
  - `salvata`: copia precedente, con la sua data;
  - `errore`: nessuna copia disponibile.
  L'interfaccia mostra sempre questo stato.
- **Dati personali** (UID, personaggi posseduti, tema scelto): in un file locale di impostazioni. Mai inviati altrove, tranne l'UID a Mihomo ed Enka.

### Interfaccia dei provider (indicativa)

```ts
interface Provider<T> {
  id: string;            // "hsr.tier.prydwen"
  game: GameId;          // "hsr" | "zzz" | "ak" | "ef" | "bd2" | "sp" | "czn"
  kind: "characters" | "tier" | "build" | "codes" | "account";
  sourceUrl: string;
  fetch(ctx: FetchCtx): Promise<T>; // lancia un errore se i dati non superano lo schema
}
```

## 6. Fonti per gioco

Situazione verificata il 2026-12-15. Le voci segnate "da verificare" le sceglie chi costruisce, con la regola: fonte gratuita, aggiornata nel 2026, leggibile in modo stabile.

| Gioco | Personaggi e immagini | Tier list | Build, team, guide | Codici | Account |
|---|---|---|---|---|---|
| HSR | StarRailRes (GitHub, Mar-7th): `index_new/en/*.json`, `icon/`, `image/` | Prydwen | Prydwen | hoyo-codes (`hoyo-codes.seria.moe/codes?game=hkrpg`) | UID tramite Mihomo (`api.mihomo.me/sr_info_parsed/{uid}`) |
| ZZZ | Enka store (`EnkaNetwork/API-docs/store/zzz/*.json`), immagini da `enka.network/ui/zzz/` | Prydwen | Prydwen | hoyo-codes (`game=nap`) | UID tramite Enka (`enka.network/api/zzz/uid/{uid}`) + store Enka per decodificare |
| AK | ArknightsGameData (GitHub, Kengxxiao) + immagini Aceship (`Arknight-Images`) | da verificare | da verificare | da verificare (codici rari) | manuale |
| EF | endfield.wiki.gg (API MediaWiki, `*_icon.png`) | Prydwen (`/arknights-endfield`), da verificare | Prydwen, da verificare | da verificare | manuale |
| BD2 | DotGG (`dotgg.gg/brown-dust-2/characters/`) | Pocket Tactics | DotGG | PocketGamer + Pocket Tactics, confrontati | manuale |
| SP | Icy Veins (`static.icy-veins.com/images/silver-palace/characters/busts/*.webp`) | Icy Veins, Prydwen | Icy Veins, Prydwen | Icy Veins (pagina codici) | manuale |
| CZN | Prydwen (`cdn.prydwen.gg/images/chaos/characters/{nome}_icon.webp`, `_card.webp`, `_full.webp`) | Prydwen | Prydwen | Destructoid + PocketGamer, confrontati | manuale |

Già verificato con il prototipo: StarRailRes, Enka (immagini e API ZZZ), Aceship, endfield.wiki.gg, DotGG, Icy Veins (immagini), immagini Prydwen di CZN, hoyo-codes e Mihomo (con UID reale).

Prydwen blocca di proposito i suoi file dati interni (`/page-data/...` risponde 410). Va letto dalle pagine visibili, e questa scelta va rispettata: niente tentativi di aggirarla.

## 7. Regole dei dati

- **Tier list:** una scheda per fonte. Dove esiste, anche la vista "Confronto" che affianca le fonti e segnala le differenze. Il filtro per modalità (endgame, storia, ecc.) compare solo se la fonte la distingue.
- **Build e guide:** l'app estrae le parti strutturate (arma, set, statistiche, priorità delle abilità, team) e un breve riassunto. La guida completa si apre con il link alla fonte. Niente testo inventato: se un campo manca, l'app scrive "non indicato dalla fonte".
- **Codici:**
  - Un codice è "attivo" se almeno una fonte lo segnala attivo.
  - Se le fonti non concordano, viene mostrato come "incerto" con i dettagli.
  - Ogni codice indica le ricompense e quando è stato visto l'ultima volta.
  - I codici di HSR e ZZZ hanno il tasto Riscatta, che apre la pagina ufficiale (`hsr.hoyoverse.com/gift?code=`, `zenless.hoyoverse.com/redemption?code=`).
  - I codici che compaiono anche nelle liste "scaduti" di altre fonti vanno marcati come incerti. Nel prototipo hoyo-codes segnava come attivo anche STARRAILGIFT.
  - Se non ci sono codici attivi, l'app scrive "Nessun codice attivo".
- **Possesso:** l'unione di quelli segnati a mano e di quelli letti dalla vetrina. Quelli letti dalla vetrina si aggiornano a ogni collegamento.
- **Statistiche finali** (HSR): somma di attributi e aggiunte di Mihomo. Vanno mostrate così come arrivano, senza ricalcoli propri.
- **Statistiche finali** (ZZZ): Enka non le fornisce già calcolate. Nella prima versione si mostrano W-Engine, dischi (statistiche principali e secondarie), set e livelli delle abilità, senza statistiche finali. Scelta mia.
- **Abbinamento dei nomi tra fonti:** ogni gioco ha un elenco di riferimento dei personaggi, preso dalla fonte "personaggi". Le altre fonti si abbinano tramite il nome normalizzato (minuscolo, senza accenti e senza punteggiatura) più una piccola tabella di alias per gioco. Un personaggio che non si riesce ad abbinare viene mostrato comunque, con nome e immagine della sua fonte, e registrato nel log.
- **Test:** ogni provider ha test su una pagina o una risposta di esempio salvata in `fixtures/`. Quando un sito cambia, si aggiorna la fixture e si ripara il lettore.

## 8. Schermate

- **Barra laterale:** i 7 giochi, l'ora dell'ultimo aggiornamento e lo stato delle fonti (per esempio "1 fonte offline").
- **Schede per gioco:**
  - **Tier list:** per fonte o a confronto. I personaggi posseduti sono a colori, gli altri in grigio.
  - **Personaggi:** griglia con ricerca. La scheda di un personaggio contiene ritratto, dati, build consigliata, team con "puoi formarlo", guida e link alla fonte, e il tasto "segna posseduto".
  - **Codici:** elenco con tasti Copia e Riscatta.
  - **Account:** UID e vetrina con equip completo (HSR, ZZZ), oppure possesso manuale (gli altri giochi). Nella scheda equip compare anche il confronto con la build consigliata.
- **Impostazioni:** tema, UID per gioco, attivazione o disattivazione delle singole fonti, tasto "aggiorna tutto", cartella cache con tasto "svuota".

## 9. Temi

Sono 3, selezionabili dalle Impostazioni e salvati tra un avvio e l'altro. Il riferimento visivo sono le pagine in `prototipo/stili/`.

| Tema | Carattere | Font | Tratti distintivi |
|---|---|---|---|
| Cinematico | Scuro, il personaggio protagonista | Saira Condensed + Saira | Ritratto a tutta altezza, sfondo tinto dal colore dell'elemento, pannelli trasparenti |
| Collezione | Chiaro, da collezionista | Unbounded + Manrope | Carte 3:4 con bordo per rarità (oro 5★, viola 4★), pannello dettagli fisso |
| Tattico | Industriale, denso | Chakra Petch + IBM Plex Sans | Cemento e giallo, cornici ad angoli tagliati, statistiche come barre |

Struttura (scelta mia): dati e logica sono unici e condivisi. Ogni tema fornisce i propri token (colori, font, raggi) e le proprie versioni di 3 schermate chiave:
- scheda personaggio ed equip;
- griglia dei personaggi;
- tier list.

Codici, Impostazioni e le parti minori usano componenti comuni stilizzati con i token del tema. Così i 3 temi restano davvero diversi senza triplicare tutto. I font vengono inclusi nell'app, non scaricati da Google Fonts.

## 9b. Lettore musicale OST (aggiunto il 2026-12-15)

Musica di sottofondo con le OST del gioco aperto. Decisioni dell'utente:
- Due sorgenti. **Locale:** una cartella per gioco con file audio dell'utente; ha la precedenza se contiene file. **YouTube:** altrimenti si usano solo playlist dei canali **ufficiali** degli studi, mai caricamenti non ufficiali.
- Aspetto approvato (anteprima del 2026-12-15): Cinematico = barra a capsula sospesa in basso; Collezione = scheda "disco" in fondo alla barra laterale; Tattico = modulo radio nella barra in alto con canale e misuratore a tacche.
- Comandi: play/pausa, precedente, successiva, volume. La musica continua quando si cambia pagina; cambiando gioco passa alla sua playlist.
- Il player YouTube è un'eccezione dichiarata alla regola "il renderer non fa richieste di rete": un iframe nascosto `youtube-nocookie.com`, consentito solo nella CSP.
- Niente animazioni dei personaggi: l'utente le ha escluse.

**Update (user decision, 2026-12-22), overrides the points above where they differ:**

- Both sources are available and the user picks one per game in the player: **Local** or **YouTube**. Default until they pick: Local when the folder has files, otherwise YouTube.
- When YouTube plays, its video is visible in the player (at least 200x200 px), because YouTube does not allow hidden players. With local files there is no video box. Collapsing the player never stops the music: with YouTube only the controls fold, and the video stays visible at that size.
- All six themes get a player skin; Astral, Jade and Ruby follow their own visual language.
- Silver Palace has no official music playlist, so it only offers local files.

## 9c. Temi scuri aggiuntivi (approvati il 2026-12-17)

Oltre ai 3 temi, l'utente ha approvato altri 3 temi scuri, selezionabili allo stesso modo:

| Tema | Colori | Font | Tratti distintivi |
|---|---|---|---|
| Astrale | blu notte #0B1022, oro #D9B46A, testo #E8E4D8, attenuato #8b93ad, carte #121a33 con bordo #2d3a5e | Marcellus + Nunito Sans | linee da carta stellare, bordi sottili oro sulla voce attiva, raggio 4-6px |
| Giada | verde inchiostro #0F1A18, giada #4FBF9A / #7FD1B0, testo #E6EDE8, attenuato #86a097, carte #17261f | Shippori Mincho + Zen Kaku Gothic New | linea giada sotto i personaggi posseduti, raggio 2px, voce attiva con barra a sinistra |
| Rubino | vinaccia #140B0F, rubino #D2344C, testo #F2E9EA, attenuato #a8949a, carte #22121a con bordo #4a1f2b | Syne + Karla | rarità a rombi ◆, non posseduti con bordo tratteggiato e opacità .55, raggio 8px |

Videoteca è stato scartato dall'utente. Ogni tema scuro riusa la struttura delle 3 schermate e ha la propria pelle del lettore OST.

## 10. Ordine di costruzione

1. Struttura dell'app, cache, sistema dei provider, stato delle fonti, impostazioni, 3 temi.
2. HSR completo: personaggi, tier list, build, team e guide, codici, account con equip.
3. ZZZ completo, con l'equip dei dischi da Enka.
4. Arknights.
5. Endfield, Browndust 2, Silver Palace, Chaos Zero Nightmare.

Ogni fase termina con l'app funzionante e verificata. Le fonti segnate "da verificare" si scelgono all'inizio della fase del loro gioco.

## 11. Lasciato a chi costruisce

- I selettori e il metodo di lettura di ogni sito, cioè HTML oppure i JSON interni (Prydwen e simili spesso li hanno).
- Le fonti "da verificare" in tabella, secondo la regola della sezione 6.
- Formato esatto della cache e tempi di timeout. Regola indicativa: 15 s per fonte, 2 tentativi.
- Come gestire più varianti dello stesso personaggio (forme, costumi BD2).

## 12. Scelte fatte da me (da controllare)

- Electron con React e TypeScript, invece di Tauri: leggere i siti con Node è più semplice.
- A ogni avvio si aggiornano tutti i giochi, non solo quello aperto.
- Chaos Zero Nightmare entra nell'ultima fase, insieme agli altri giochi senza account automatico.
- I temi cambiano anche il layout delle 3 schermate chiave, non solo i colori.
- Nessuna fusione tra le tier list: una per fonte, più il confronto.
- I codici con fonti in disaccordo vengono mostrati come "incerti", non nascosti.
