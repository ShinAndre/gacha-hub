# Overlay with live help

A window over the game that helps while a stage of Arknights is played by hand. For the other games it shows the pages of the
app, without following what happens. Windows only for now; Android needs other permissions and comes later, if at all.

## Decided with the user

- It follows the stage by **reading the screen**. The other way considered, a key pressed at every step, stays as the correction.
- The help depends on the operators in use.

## Rules

- It only looks at the window of the game. It never clicks or types in it, and never touches its files, memory or network.
- Pictures are read in memory and thrown away. Nothing is saved or sent.
- It is off until opened from the page of a stage, and stops reading when closed.
- The terms of Yostar forbid automation and unauthorised programs that interfere with the game, and say nothing we found about
  overlays: the page tells it before the first use.

## Parts

1. `shared/live-help.ts`, no screen needed.
   - `rankSquads`: squads of PRTS Copilot against the operators picked. A part whose operator is missing goes to one of the same
     class. Fewest parts missing first, then fewest replaced, then the most trusted.
   - `isUseful`: when too much is missing or replaced the overlay says so and shows the general advice of the stage instead.
   - `follow`: the next step from kills and deployment points. A sudden fall of the points is a deployment, a sudden rise a
     retreat. Skills leave no trace: they pass with the key, or when enemies of a later step are defeated.
   - `createSteady`: a number counts only when read twice and possible.
2. Reading: kills and total at the top, points at the bottom right, twice a second. Positions are fractions of the window. The
   digits are matched with shapes taken from the game. The text recognition of Windows was tried and got 22 of 32 right on
   drawn numbers, losing single digits and taking "/" for 1.
3. Window: transparent, always on top, clicks pass through; keys show or hide it and go one step forward or back. It needs
   the game in a window or borderless.
4. Page of a stage: pick the operators in use, kept in the settings, choose among the squads that suit them, then "Open over
   the game". Bosses and flying enemies are announced with how many enemies come before them. Not on a phone.

## Tried on the real game

A stage played by hand at 1920x1080 (LS-1, 25 December 2026) was photographed and played back in a window of its own.

- Thumbnails of the window stay on the first picture; the live stream of the same window works, full screen included.
- All 128 counters were read right, with shapes learned from half of the pictures and tried on the other half, and with the
  shapes of the small counter tried on the large one. Reduced to 1280x720 and drawn large again, 124 were read and none was wrong.
- A counter the reader is not sure of is skipped, and looked at again half a second later.
- What waits on a step about the speed of the game goes to the next step, or squads would lose their conditions.

Not tried yet: the overlay over the real game, the game in a window with a title bar (its height is taken off), screens that
are not 16:9, and special modes with other counters.

## By itself (26 December 2026)

Asked for by the user: more automatic, more live, every stage, operators known in any outfit.

- `overlay.watch`: every 5 s the window of the game is looked for; the overlay opens with it, stays out of sight until there
  is a stage, and closes with it. Closed by hand, it waits for the next start of the game. Off: `akLive` in the settings.
- Stage: the title on the loading screen, or in the panel of the stage, is read with Tesseract in a thread of its own
  (package inside the app, nothing is sent) and looked for among all the stages (`find-stage.ts`). Stages with the same title
  are told apart by the number of enemies. Tried on a quarter of the 2216 stages: all found with a clean title, 93% with
  letters misread, never a wrong one.
- Operators: each card is compared with the portraits of all the outfits, made 20x20 (`read-cards.ts`). The app comes with
  1353 of them (`src/main/data/ak-faces.json.gz`) and adds the new ones once a day. An outfit it does not know is left out,
  never guessed.
- Light of the card: who can be paid. Red card: who is coming back. A card that is gone: who is on the field (`field.ts`).
- `live-plan.ts`: a step is done when its operator is seen to go or leave; another order is fine; who fell is asked for again;
  with three strangers on the field the squad is no longer followed.
- `suggest.ts`: without a squad, advice from the roles that are missing, the enemies to come, the map and the ways.
  Squads of fewer than four operators are followed only when picked by hand: they need the strongest accounts.

Measured on PR-B-1, played by hand: 12 operators out of 12, a summer outfit included, and all 19 times somebody went on the
field or left it.

Not seen: the tile an operator really stands on, and when a skill is ready. Not tried: more than twelve cards in the row
(tried smaller, by guess), Integrated Strategies and other modes with rules of their own.

## Video guides of expert players (26 December 2026)

Asked for by the user: advice from experts such as KyoStinV, for new and veteran players, within the rules of the game.

- Authors: KyoStinV first, then Eckogen (`stage-videos.ts`). Their videos are played with the player of YouTube, never copied.
- `guide-videos.json`: id and title of the 4200 guides published until December 2026. The last hundred videos of each channel are
  read once a day and kept, so the new ones arrive by themselves.
- A video belongs to a stage when its title names it: codes, ranges, whole chapters or events, operations by name. Events that
  use the same codes need their number or name in the title, otherwise nothing is matched. Measured: 1950 stages of 2216 have one.
- A video of several stages starts where this one does: the moments are written in its description, read when it is played.
- Stage page: section "Video guides". Over the game: F10 opens them in a window of their own on the other side of the display,
  and closes it. Music of the app is silent meanwhile. "Off" in the settings, source `ak.videos`, removes all of it.

The steps of the overlay do not come from the videos: squads and tiles are only seen in the pictures.
Rules: it is a window with a video beside the game; nothing is read from the game, sent to it or clicked in it for this.

## Cards over other games (26 December 2026)

Asked for by the user: a window over other games too, opened only when wanted, that gives information and never clicks.
Done for Limbus Company and Chaos Zero Nightmare.

- It shows what the app knows already: build, team and resources to max of up to twelve characters picked in the Guides of the
  game, or with "Show over the game" in the page of a character. They are kept in the settings (`overlayTeam`).
- It never looks at the screen or for the window of the game, and never clicks, types or reads anything in it. What it shows
  does not depend on what happens in the game.
- F7 next character, F6 the one before, F10 next page (nothing can be scrolled over a game), F8 hide or show, F9 move. The keys
  are taken only while it is open. The game must run in a window or borderless.
- A pop-up tells the risk each time before the window opens, until "Do not show this again" is ticked for that game
  (`overlayAccepted`). Without a yes nothing opens.
- One window over the games at a time. While these cards are open the help for Arknights does not look for its game.

What the terms say, read on 26 December 2026. None of them names windows like this one, and none allows them. No ban for a
window that only shows information was found, which is no guarantee.

| Game | Rules | Choice |
| --- | --- | --- |
| Limbus Company | No changes to the game, no programs added to it | Done |
| Chaos Zero Nightmare | No macros, no programs that change data or make the game play abnormally | Done |
| Star Rail, Zenless Zone Zero | "Cheats" give an unfair advantage; support is said to advise against third-party programs | Only if the user accepts the doubt |
| Wuthering Waves | No plug-ins or unauthorised programs, anti-cheat ACE | Left out |
| Silver Palace | Fair play notices with many bans; full terms not found | Left out |
| OUTERPLANE | Programs not authorised by Major Nine are forbidden, permanent ban on the first offence; many bans in 2026 (cheats and automated farming) | Left out |
| Fate/Grand Order | Only on phones: no window of the PC to go over | Left out |
| Arknights: Endfield | Every program not expressly authorised is forbidden | Left out |

The list of the games is `shared/over-game.ts`; main refuses the others.
