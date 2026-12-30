<p align="center">
  <img src="docs/logo.png" alt="Parametric 3D Lab" width="150" />
</p>

<h1 align="center">Parametric 3D Lab</h1>

<p align="center">
  <a href="README.pt-BR.md"><img alt="Ler em Português" src="https://img.shields.io/badge/Ler%20em-Portugu%C3%AAs%20(BR)-16a36a?style=for-the-badge" /></a>
</p>

<p align="center">
  <b>From parameter to printed part: design custom 3D objects right in your browser, nothing to install.</b>
</p>

<p align="center">
  <a href="https://bjmvictor.github.io/parametric-3d-lab/"><img alt="Open the app" height="64" src="https://img.shields.io/badge/%E2%96%B6%20Open%20the%20app-16a36a?style=for-the-badge" /></a>
</p>

<p align="center">
  <a href="https://github.com/bjmvictor/parametric-3d-lab/releases"><img alt="Version" src="https://img.shields.io/github/package-json/v/bjmvictor/parametric-3d-lab?label=version&color=16a36a" /></a>
  <a href="https://github.com/bjmvictor/parametric-3d-lab/actions/workflows/deploy.yml"><img alt="Deploy" src="https://img.shields.io/github/actions/workflow/status/bjmvictor/parametric-3d-lab/deploy.yml?label=deploy" /></a>
  <a href="https://bjmvictor.github.io/parametric-3d-lab/"><img alt="Demo" src="https://img.shields.io/badge/demo-online-16a36a" /></a>
  <a href="https://github.com/bjmvictor/parametric-3d-lab/issues"><img alt="Issues" src="https://img.shields.io/github/issues/bjmvictor/parametric-3d-lab" /></a>
  <a href="https://github.com/bjmvictor/parametric-3d-lab/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/bjmvictor/parametric-3d-lab?style=flat" /></a>
  <a href="https://github.com/bjmvictor/parametric-3d-lab/network/members"><img alt="Forks" src="https://img.shields.io/github/forks/bjmvictor/parametric-3d-lab?style=flat" /></a>
  <a href="https://github.com/bjmvictor/parametric-3d-lab/commits"><img alt="Last commit" src="https://img.shields.io/github/last-commit/bjmvictor/parametric-3d-lab" /></a>
  <a href="LICENSE"><img alt="GPL-3.0 License" src="https://img.shields.io/github/license/bjmvictor/parametric-3d-lab" /></a>
  <img alt="Languages" src="https://img.shields.io/badge/languages-EN%20%7C%20PT%20%7C%20ES%20%7C%20FR%20%7C%20DE%20%7C%20ZH%20%7C%20JA%20%7C%20KO-blue" />
</p>

<p align="center">
  <a href="#models">Models</a> ·
  <a href="#features">Features</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="https://github.com/bjmvictor/parametric-3d-lab/issues/new">Report an issue</a>
</p>

<p align="center">
  <img src="docs/screenshot-en.png" alt="Parametric 3D Lab screenshot" width="900" />
</p>

**Parametric 3D Lab** (or **p3dlab**) is a free parametric 3D object generator. You adjust the parameters (text, font, shape, hole, colors), see the result instantly in 3D or in 2D with dimensions, and export **multicolor 3MF**, **STL** or **OBJ**, ready for your slicer. Everything runs in the browser: no server, no account, no fees, and your models never leave your computer.

## Models

| Model | Highlights |
|---|---|
| Name keychain | 7 base shapes (Bubble, Outline, Tag, Badge, Heart, Wave, Circle), 12 icons, raised, engraved or flush text |
| Name with initial | Large initial letter with the name on top, in 3 colors. The surrounding border can be turned off (or set to 0 mm): the letter itself becomes the background and the ring takes the initial's color |
| Flower | Name in the center of a flower: petal count, shape and width, center size and height, in 3 colors |
| Cheese | Name on a cheese (block, wedge or outline) with random holes, bites on the edge and a shuffle button for new variations |
| Pet tag | Bone, circle, heart, hexagon and shield, with name and phone number |
| Spinner | Disc that spins inside its frame, printed already assembled (*print-in-place*) |
| Luggage tag | Tag with a strap slot and several lines of text |
| Text clicker | Text that really clicks: a base for an MX keyboard switch (bought separately) and a cap with the text. 6 shapes, icon, optional keychain ring, 1 to 4 switches |
| Letter keyboard | Mini keyboard with one key and one switch per letter, in one or more rows, with printable keycaps |
| Custom clicker | Cookie, bonbon, capture ball, stop button, piano, icon or your own SVG in up to 2 colors |
| Phone case | Made-to-measure cases for 60 phones (Galaxy S20 FE to S26 and A series, iPhone 13 to 17, Xiaomi, Redmi, Poco X3 to X7, Motorola and Pixel) or any other from your own measurements. 33 back patterns in a catalog with previews, or your own SVG: cut through, in another color, engraved or raised. Edge types, corner reinforcement, side textures, camera guard, text, and a swappable back. For rigid materials (PLA, PETG): relief cuts, a lip that is stronger at the corners, and buttons as separate parts that go in from the inside and still move (or a full gap in the side). Skeleton styles that protect just the corners, a flexible chainmail back, a print-in-place kickstand, a recess for a magnetic ring (MagSafe), and a logo or round logo window for iPhones |
| Filament painting (beta) | HueForge / Chroma Canvas style. Each pixel gets the height whose predicted color (translucent filaments stacked, using TD) is closest to the original. The filament order and swap layers are optimized automatically. Up to 3 color regions with their own stacks (AMS), filament library, color suggestions, crop/zoom, rounded corners and a hole. Shows a 2D comparison of the original and the predicted result, the fidelity (ΔE) and swap instructions as TXT |

Two types: **recessed** (the default: the cap sinks into the base, which hides the switch) and **protruding**. Caps have a keycap-like taper and rounded edges, artwork can be raised, flush or engraved, the base wall can have a texture (waves, diamonds, bubbles, bricks), and letter keyboards can have a curved division between keys. Each piece is its own object in the 3MF (or one STL per piece). Raised artwork needs supports inside the cap; inset pieces or flush artwork print without them. Print the *Fit test* preset first to set the clearances for your printer.

**Phone cases:** the case prints with the back on the plate, without supports. TPU works best; the *Material* option sets the clearance (0.15 mm for TPU, 0.2 mm for PLA or PETG). It can also be split into a **frame and a swappable back**: the back goes in from the inside and the phone holds it in place, so a new look only takes a new back. Print the thin *Fit test* preset first. Where the measurements come from (`src/core/phones.js`): Apple's Accessory Design Guidelines for the iPhones and the 3D models Samsung publishes for the Galaxy S line (S21 to S26, except the S23 FE, S24 FE and S25 Edge). The other phones were **estimated from catalog photos**, scaled by their official size, and can be off by up to 1 mm; the app says so when you pick one, and the *Fine tuning* tab corrects them.

## Features

- **3D and 2D views:** the **2D** button shows the part from above, with outlines and width, height and thickness dimensions in mm. Drag to pan and scroll to zoom.
- **Fonts:** 27 bundled fonts, plus any **Google Fonts** family (picked from a searchable list with previews, via the Fontsource CDN) or your own **TTF, OTF or WOFF** file. Google Fonts work in shared links; uploaded fonts are saved in your browser.
- **Ring:** **simple** (the default: just a ring, without deforming the part, freely placed with X/Z; if it ends up floating, it snaps to the part on its own), **attached** (joined to the part with a rounded tab) or an internal hole. Rounding: none, inner (the hole) or both (the hole and the ring's outer edge).
- **Separate parts for press-fit:** you choose which colors become their own parts; the others stay together as a single one. The lower part gets a pocket with clearance and the upper one a plug with the same outline. Clearance and fit depth are adjustable; output as 3MF (one object per part, with its colors on their filaments) or a ZIP of STLs, also straight from the preview.
- **Style (name keychain, name with initial, flower, pet tag and spinner):** choose which parts get it (for example, petals and center), with one style for all or a different one for each. Textures on the top face, built in (cookie, dots, stripes) or from your own black and white file (SVG, PNG or JPG), raised, engraved or flush, with invert, depth, position and rotation. You can also draw right on the part with a brush and an eraser; clicking the draw button again closes the drawing mode.
- **Shortcuts:** Ctrl+Z undoes and Ctrl+Y redoes, Ctrl+D duplicates the object, Delete removes it (after confirming) and Ctrl+K or Ctrl+L opens the community models. The full list is in Help → Keyboard shortcuts.
- **Export:** multicolor 3MF, STL, OBJ or PNG. In the 3MF, each color is a part with its filament already assigned. Works in Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer and Anycubic Slicer (the file carries both `model_settings.config` and `Slic3r_PE_model.config`; in the Prusa-based ones, answer *Yes* when asked whether the parts are a single object). The app shows which color goes on each filament.
- **Languages:** English, Portuguese, Spanish, French, German, Simplified Chinese, Japanese and Korean, chosen with the globe button in the header. On the first visit the app follows your browser/system language, and falls back to English.
- **Dark mode:** the moon/sun button next to the language selector switches between dark and light; until you pick one, the app follows the system theme.
- **Projects:** save in the browser (Ctrl+S) and open later (Ctrl+O). To move to another computer, use Export and Import in the `.p3dlab.json` format (`.u3dm.json` files from older versions also open). When you import or open a project, its values become the fields' defaults.
- **Quick colors:** click a color chip above the viewer to open a palette and swap that part's color instantly.
- **Share:** copy a link with all parameters, submit the model to the community or share the `.p3dlab.json` file.
- **Several objects at once:** each object has a card above the parameters; click the empty slot to add another. They sit side by side on the plate, each with its own model and parameters. Click a card, or the object in 3D, to edit only that one. Exports, saved projects and links include them all; in the 3MF, each one is its own object.
- **Separate colors:** separates the colors in the preview, one above the other, so you can check how each part is cut. It does not change the export.
- **Panels:** on the left, the parameters in tabs (changed fields turn orange, with a ↺ arrow that resets just that field); on the right, the models and presets.

## Getting started

```bash
npm install
npm run dev                  # http://localhost:5173
npm run build                # builds the dist/ folder (static hosting)
node tools/smoke-test.mjs    # builds every model and checks that the meshes are closed
node tools/check-locales.mjs # checks that every language has all the texts
```

### GitHub Pages

The app is 100% static (3D processing runs in the browser, in WebAssembly), so it runs directly on GitHub Pages. The [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) workflow tests, builds and publishes the site on every push. To enable it, once: **Settings → Pages → Source: GitHub Actions**.

## Architecture

```
src/
  core/geom2d.js     2D operations (Clipper): union, difference, offset, shapes
  core/fonts.js      fonts (bundled, Google Fonts and uploaded) → 2D regions (opentype.js)
  core/icons.js      procedural icons
  core/mesh.js       extrusion and 3D booleans (manifold-3d): always-closed meshes
  core/plate.js      layout of several objects on the plate
  core/features.js   reusable pieces: bases, ring/hole, text styles, schemas
  models/*.js        one file per model
  tools/index.js     tools (model groups + presets) shown in the menu
  i18n.js            t(), current language and number formatting
  locales.js         translations (English and Spanish); the other languages are in locales/
  help.js            Help text in each language
  project.js         save, open, export and import projects
  export/            STL, 3MF and OBJ; separate.js splits parts for press-fit
  ui.js              side panel generated from the schema
  viewer.js          3D and 2D viewer (Three.js)
  dims2d.js          mm dimensions in the 2D view
```

### Community models

Anyone can publish a preset without coding: build your piece and click **Submit my model** in the Community section of the right panel. Models live in [parametric-3d-lab-models](https://github.com/bjmvictor/parametric-3d-lab-models); the rules are in [docs/biblioteca-comunidade.md](docs/biblioteca-comunidade.md) (in Portuguese).

### Adding a new model

1. Create `src/models/myItem.js` exporting:
   ```js
   export default {
     id: 'my-item', name: 'Meu item', icon: 'box', description: '...',
     groups: [{ title: 'Medidas', fields: [
       { key: 'width', label: 'Largura', type: 'range', min: 10, max: 100, step: 1, unit: 'mm', default: 40 },
       { key: 'colorBase', label: 'Base', type: 'color', default: '#ffffff' },
     ] }],
     filename: (p) => 'my_item',
     async build(p) {
       const geometry = await layered([{ region: circle(0, 0, p.width / 2), z0: 0, z1: 3 }]);
       return [{ name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry }];
     },
   };
   ```
2. Register it in `src/models/index.js` and add it to a tool in `src/tools/index.js`. Presets live there too (`{ id, name, model, params }`). A new tool is just another entry in `TOOLS`; remove `soon: true` to enable it.
3. Translate the new strings (name, description, titles, labels and options) in `src/locales.js`. The code uses the Portuguese text as the key: `'Largura': ['Width', 'Ancho']`. Untranslated text shows in Portuguese.

A new **clicker shape** is even shorter: add a function to `STYLES` in `src/models/clickerCustom.js` that returns the 2D outline of the cap and its details, plus its colors in `LOOKS`. `src/core/clicker.js` takes care of the switch socket, the stem, the ring and the print layout.

A new **phone** is one entry in `src/core/phones.js`, and a new **back pattern** is one entry in `PATTERNS` (`src/core/patterns.js`): return separate shapes (`cells`) or lines (`lines`), and it shows up in the catalog with its preview.

The available field types are `text`, `textarea`, `range`, `toggle`, `segmented`, `chips`, `catalog` (options with previews), `icon`, `font`, `color` and `note` (explanatory text, no value). To hide a field depending on another value, use `show: (p) => ...`. Set `separable: false` on the model when its parts cannot be split for press-fit.

For shapes that are not extrusions (like the spinner's pins), use `getManifold()` and the manifold-3d primitives (`cylinder`, `sphere`, `revolve`, booleans).

## License

Copyright © 2026 Benjamin Victor.

Parametric 3D Lab is free software, released under the [GNU General Public License](LICENSE), version 3 or (at your option) any later version. You may use, study, change and share it, including commercially, but anyone who distributes a version of it, modified or not, must provide the source code under the same license. It comes with no warranty.

- **The objects you create are yours.** The license covers the app, not the files it exports.
- Releases up to v1.0.1 were published under the MIT License and remain available under it.

The fonts in `public/fonts/` come from Google Fonts (via Fontsource) and use the SIL Open Font License 1.1, except Luckiest Guy, Permanent Marker and Yellowtail, which use the Apache License 2.0.
