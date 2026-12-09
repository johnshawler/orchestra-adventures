# The course backend

The single source of truth for how the backend and the game work together is the backend overview page:

https://trainer-test.thetamusic.com/ssi/tachikawa/ostest/backend/overview.html

Read it there. This repository keeps no copy of it, so nothing here can go stale.

In this game, the connection is `src/backend.js`. The game's side of it is in `src/realm-game.js` (which games a climb plays: those for the question types the level lists) and in the backend section of `src/realm-play.js` (which question goes on which island, how an answer is judged and saved).
