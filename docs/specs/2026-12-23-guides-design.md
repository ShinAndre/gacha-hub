# Guides: Arknights stages and farming

Approved by the user on 23 December 2026 ("Dati, video e squadre").

## Intent

- Arknights: a guide for every stage of the campaign and of the events, running, upcoming and past.
- All seven games: how to farm best, both the currency for pulls and the other resources, and the daily and weekly routine.

Personal use only. Free sources, no accounts. Everything keeps the rules of the app: live data, a saved copy when a source fails,
"Possibly outdated" when a page declares a date older than 30 days, a link to every source.

## Approaches

No written English guide stage by stage exists. Considered:

1. Stage data and a button to look for a video.
2. The same plus squads of players from the MAA (PRTS Copilot) site, with operators in English. **Chosen.** They are contributions
   of players, so votes, author and date are shown, and robots.txt of the API cannot be read (it answers 401).
3. myrtle.moe: refused, its terms forbid automated extraction without permission. The stage page links to it.

## Sources

| Id | What | From |
| --- | --- | --- |
| `ak.stages` | stages, zones, events with dates, drops, enemies with statistics, Chinese operator names | ArknightsAssets/ArknightsGamedata |
| `ak.stage.<id>` (on demand) | map, enemy count, limits | level file of the same repository |
| `ak.squads` (on demand, `ak.squads.<id>`, `ak.squad.<n>`) | squads and their steps | prts.maa.plus |
| `ak.materials.penguin` | best stages per material, computed from real drops | Penguin Statistics, global server |
| `ak.farming.wiki` | Orundum, Originite Prime, Annihilation, LMD, certificates, credits | Arknights Terra Wiki |
| `<game>.farming.game8` | hsr, zzz, ef, sp, czn | Game8 |
| `bd2.farming.wiki` | Browndust 2 | browndust2.wiki |

## Rules

- Farming pages are condensed: per heading the first sentences, short lists and tables; the whole article is one click away.
- A page that is gone does not hide the others: it stays as a link. A site that does not answer keeps the saved copy.
- Sanity per item is the cost of the stage divided by the drop rate; other drops are not counted and the interface says so.
  Fewer than 100 reports: not shown.
- Advice on a stage is computed from the statistics of its enemies: flying units, DEF from 800, RES from 50, bosses, Arts damage.
- Level files and squads are read only when a stage is opened, and at most once a day.
- Stages only with a story are left out. The challenge version of a stage is a note on it, Story/Standard/Adverse are its modes.
