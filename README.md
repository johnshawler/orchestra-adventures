# Orchestra Adventures

**Twelve chapters, one for each level of Orchestra 1, for violin, viola, cello and double bass**

A climbing game for string players, made from [Band Adventures](https://github.com/johnshawler/band-adventures) (its `test` branch) the way [Music Theory Adventures](https://github.com/johnshawler/music-theory-adventures) was. Each chapter is a climb up a landmark on a stair of floating islands, and each island holds one exercise, in turn: Read Rhythms, Fingering Trainer, Write Notes, Read Notes and Terms & Symbols (and Key Signatures from Chapter 7), three times round. It keeps Band Adventures' fantasy look, its twelve landmarks and their summit scenes.

## What is different for strings

- **Instruments:** violin (treble clef), viola (alto clef), cello (bass clef) and double bass (bass clef, sounding an octave below the written note). The staff draws the alto clef, and the Terms game knows "Alto clef".
- **Fingering Trainer:** the standing stone holds a fingerboard in first position, seen from the scroll: the four strings from low to high, a gem for each open string and one for each finger spot (violin and viola: 1, low 2, high 2, 3, 4; cello: 1 to 4; bass: 1, 2, 4 and third position). The player touches the spot that plays the note. Any spot that sounds the written note counts, so A on the viola is the open A string or 4 on D. Spots are worked out from each instrument's tuning (`src/units-data.json`), so there is no fingering chart to keep.
- **Sound:** strings do not transpose (the bass sounds an octave down), and the rhythm's note is D.

## Questions

- The [backend overview page](https://trainer-test.thetamusic.com/ssi/tachikawa/ostest/backend/overview.html) is the single source of truth for how the game and the course backend work together; [docs/backend.md](docs/backend.md) only points there.
- On the test page, with a test student chosen, the backend decides what the overview says it owns. The game has a chapter for each of the course's levels. A climb plays only the games for the question types its level lists (read is Read Notes, write is Write Notes, play is the Fingering Trainer, rhythm is Read Rhythms, terms is Terms & Symbols), so Key Signatures, which has no backend type, is not played. Every question comes from the backend, and every answer is saved to that student's playthrough under the frontend id `orchestra-adventures`. How many questions there are, and their order, are the game's choice: three rounds of the level's games. The backend writes sharps as `Fs4`; the game reads them as F♯4.
- The game falls back to its own questions only when the backend can't be reached (or doesn't answer within six seconds) or has no such level, and the test page says so.
- Without a backend the game makes its own questions. The notes each level adds per instrument are in `src/units-data.json` and the terms in `src/chapters.js`. They are a placeholder, written for this game, until the course's own content can be read here.

## How it is built

- `index.html` is the whole game: one page, three.js from jsDelivr, fonts from Google Fonts, sound synthesized in the browser. `python3 build.py` assembles it from `src/`; `python3 build.py test` builds the test page.
- `src/realm-head.html` page markup and styles; `kits.js` rendering and sound kits; `chapters.js` the twelve chapters; `scene-*.js` each chapter's scenery; `finale.js` the summit scenes; `realm-game.js` the world and the game props; `realm-play.js` the game rules, input and HUD; `realm-map.js` the map; `realm-tail.js` the render loop and controls; `backend.js` the backend connection; `dev-students.html` the test page's student picker.
- The release number shows top left; it is `VERSION` in `src/realm-game.js`.

## Publishing

- Work happens on the `test` branch and shows at https://johnshawler.com/orchestra/test/ (Worker `orchestra-adventures-test`, `deploy/test-page/`). Publish it with `python3 publish-test.py "What changed"`.
- The real game will be https://johnshawler.com/orchestra/ (Worker `orchestra-adventures` in `deploy/johnshawler-com/`, passing through the GitHub Pages build of `main`). Merge `test` into `main`, then `python3 release.py "What changed for the player"`; it adds one to `VERSION`.
- Both scripts add each published change to the [project board](https://github.com/users/johnshawler/projects/1), titled "Orchestra Adventures: …": In Progress while it is only on the test page, Done once it is in the real game.

URL options: `?ch=<n>` opens a chapter; `?size=1920x1080` renders at a higher resolution; `?shadow=4096` uses a sharper shadow map.
