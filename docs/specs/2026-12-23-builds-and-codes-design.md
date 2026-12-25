# Builds and codes for the other six games

Approved by the user in chat on 2026-12-23 (sources, and old Browndust 2 guides shown with a warning).
Since 25 December 2026 Limbus Company has the place of Browndust 2: see the end of `2026-12-15-gacha-hub-design.md`.

## Goal

The six games that only had tier lists get what Honkai: Star Rail has: active codes, and a recommended build with
teams on each character's page. Personal use, free sources, robots.txt respected, no logins.

## Sources

| Game | Codes | Builds |
| --- | --- | --- |
| zzz | hoyo-codes (`nap`), Game8 435683 | Game8 agent pages, index = menu "Released Characters" |
| ak | gacha.gg | arknightsguide.com (Rhodes Field Guide), index = sitemap |
| ef | Game8 571509, gacha.gg | Game8 "X Build" pages; teams from the "Team Comps" page each one links |
| sp | Pocket Tactics, gacha.gg | Game8 "X Best Build and Teams" pages |
| czn | Game8 557967, PocketGamer | Game8 "X Best Team (and Build)" pages |
| bd2 | gacha.gg, browndust2.wiki | dotgg.gg character guides (2025 to January 2026) |

## Approaches considered

1. **Labelled fields per game (chosen).** A build variant may carry `fields: { label, values }[]`; every theme draws them
   as rows. Star Rail keeps its own shape and look.
2. Map every game onto the Star Rail fields (light cone, relics...). Less code, but wrong words for each game.
3. One type and one page per game. Exact, but six pages times six themes.

## Rules

- Nothing is invented: a field the page does not have is left out, a page without a build is an error and the saved
  copy stays.
- A source older than 30 days shows "Possibly outdated" (existing rule): this is what marks the Browndust 2 guides.
- Codes: only what a source calls working. gacha.gg's "Reported, not confirmed yet" is ignored: on 2026-12-23 it listed
  Endfield codes under Arknights. A code with an end date stops being active then, even if the page is not updated.
- A code active in one source and expired in another is "Uncertain".
- "Redeem" opens the official page of the game; for a game that only redeems inside the game, the app says where.
- Teams use the same "You can build it" / "Missing" as Star Rail. Bangboos and Motives are not members.

## Out of scope

Accounts of the other games.

## Steps

1. Codes: report with end dates, one parser per source, tab for all games.
2. Build type with labelled fields, shown by all six themes.
3. Build sources per game in the main process (index, page, parser) instead of the Star Rail special case.
4. Parsers for Game8 (zzz, ef, sp, czn), Rhodes Field Guide, dotGG, checked against every page.
5. Review, check in the built app with live sources, install.
