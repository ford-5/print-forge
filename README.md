# Print Forge

Type what you want to 3D print. It gets built from simple shapes, can be sculpted from a real photo, and downloads as an STL file. Everything runs in the browser; photos are never uploaded.

- `index.html`: the page and its script
- `style.css`: the look (colors are variables at the top, with a dark mode)
- `forge3d.js`: the engine: recipes, distance shapes, photo reading, surface nets, STL and 3MF export, measuring, layers, preview
- `logo.svg`: the logo and browser-tab icon

Open `index.html` in a browser, or serve the folder with any simple web server.

## Features
- Type a wish (130+ recipes), change the shapes, sculpt with front/side photos, download an STL.
- 🐉 Hero minis: heroes saved by Dragon Table in the same browser (localStorage `characters`) appear as buttons; `forgeHeroRecipe` turns class + species into a figure, with their name.
- 🔑 Keychain loop (on the highest solid spot, or lying flat at the front for flat things) and ✍️ name text (raised letters on a plate touching the model's front at floor level), both in `forgeBuild`.
- 🖼️ Glowing photo plaque (lithophane): `forgePlaque` builds a thin standing tile straight from the photo (dark = thick), with a frame and a foot.
- 📚 My creations: saved in localStorage `printForgeShelf` (shapes, settings and a small picture; photos are not saved).
- Tiny loose specks are dropped after building (`forgeDropSpecks`).
- 🎚️ Fine tuner (Shapes tab): move, resize (mm, cm or %) and turn one piece at a time in real printed sizes. The scale is locked while tuning (`keepScale`), so the other pieces don't change.
- 📏 Numbers & layers tab: size, volume, and an estimated weight (`forgePlasticVolume`: two walls plus the infill, no supports), and a slider that cuts the model at any layer (`forgeSliceLoops`).
- 🎲 Game maker tab: minis, dice, dungeon tiles, tokens, coins, condition rings, turn-order clips, Tower trophies and a print kit for tabletop games, all in one place.
- 🏆 Tower trophies (Game maker tab): `forgeTowerTrophy` makes a tower with the Dragon Table Tower floor you reached (1 to 20), a stone ring for each boss floor and a roof at 20. Heroes with `tower.best` in localStorage `characters` get a button.
- 🎨 Multicolor tab: a color for each piece, saved as a 3MF with one part per color (`forgeMake3mf`). The file was checked by a script, but not yet opened in a slicer. Models from the medal, box, pixel and block makers can't be split into color parts yet.
- 💡 Tips from 3D printing YouTubers, with links (`TIPS` in index.html).
- 🔄 Update button: when publishing, bump `PF_VERSION` in index.html AND `version.json` (same text), so the button and the automatic check see the new version.
