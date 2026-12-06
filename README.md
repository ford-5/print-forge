# Print Forge

Type what you want to 3D print. It gets built from simple shapes, can be sculpted from a real photo, and downloads as an STL file. Everything runs in the browser; photos are never uploaded.

- `index.html`: the page and its script
- `style.css`: the look (colors are variables at the top, with a dark mode)
- `forge3d.js`: the engine: recipes, distance shapes, photo reading, surface nets, STL export, preview
- `logo.svg`: the logo and browser-tab icon

Open `index.html` in a browser, or serve the folder with any simple web server.

## Features
- Type a wish (130+ recipes), change the shapes, sculpt with front/side photos, download an STL.
- 🐉 Hero minis: heroes saved by Dragon Table in the same browser (localStorage `characters`) appear as buttons; `forgeHeroRecipe` turns class + species into a figure, with their name.
- 🔑 Keychain loop (on the highest solid spot, or lying flat at the front for flat things) and ✍️ name text (raised letters on a plate touching the model's front at floor level), both in `forgeBuild`.
- 🖼️ Glowing photo plaque (lithophane): `forgePlaque` builds a thin standing tile straight from the photo (dark = thick), with a frame and a foot.
- 📚 My creations: saved in localStorage `printForgeShelf` (shapes, settings and a small picture; photos are not saved).
- Tiny loose specks are dropped after building (`forgeDropSpecks`).
- 🔄 Update button: when publishing, bump `PF_VERSION` in index.html AND `version.json` (same text), so the button and the automatic check see the new version.
