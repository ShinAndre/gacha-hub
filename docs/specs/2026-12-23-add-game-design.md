# Add a game from the app

**Intent.** Besides the seven built-in games, add any other gacha from Settings and let the app collect its characters, tier
lists, builds, codes and guides by itself.

**Approach chosen.** The catalogue of gacha.gg is the base, completed by Game8 where the game is there. Discarded: an
address pasted by hand (every site is written differently, so the result would be guesswork) and gacha.gg alone (few full builds).

## What the person sees

- Settings, Games, "Add a game": search by name, pick a game, read what was found, then add it.
- The preview names what is missing ("Not found") before anything is added. A game without characters cannot be added.
- A tab whose sources all have nothing for that game is not shown. Nothing is made up.
- An added game updates with the others. "Remove" asks first, then deletes its saved data; the owned characters and the
  music stay, and come back if the game is added again.

## Rules

- The id is `x-<slug on gacha.gg>`. A game can only be added when its slug is in the catalogue.
- Eight sources per game (`src/shared/added-games.ts`). A page that is not there is `not-found`, which is no failure.
- A build comes from gacha.gg, or else from Game8, and names the one used.
- Tier lists and guides of Game8 older than 365 days count as not found.
- One request at a time per site, like the rest of the app: the pictures of a new game arrive over some minutes.
- The first download of a game does not wait for the refresh of the others.
- A game gacha.gg has no roster of gets the characters of its tier list there. For four games looked at by hand
  (`ROSTER_ELSEWHERE`) the tier list of Pocket Gamer or Game8 names them. A character without a picture shows its initials.
- Game8 has pages of characters without a build: the preview says "up to" until it has read them all, a few at a time,
  then the real number. Leaving the preview stops the reading.
- Looked at and not used: MeowDB (its robots.txt asks for permission first), GameWith (its picture host refuses automatic
  downloads, its list is from August 2026), fan pages with one undated list.
- Names that gacha.gg lists with no picture and no data yet are left out; they do not stop the game from being added.

## Not included

Arknights-style stage guides, a live account, an official playlist (local files or a chosen playlist work) and a drawn
character of the game on the music bar (a generic traveller walks there).
