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
4. Page of a stage: pick the operators in use, kept in the settings, then "Open over the game".

## Open until tried on the real game

Whether the window can be captured while it fills the screen, the shape of the digits, and how the positions change with the
shape of the window.
