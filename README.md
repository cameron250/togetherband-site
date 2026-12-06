# #TOGETHERBAND B2B Studio

A browser-based studio for building partner proposals: brand a Special Edition
#TOGETHERBAND for a corporate or charity partner, see the packaging with their
logo on it, price the order and generate the presentation.

Open `index.html` through any static web server (or GitHub Pages). There is no build step.

```
python3 -m http.server 8000   # then visit http://localhost:8000
```

## What it does

- **Packaging**: a turnable 3D gift box, flat front/back proofs of the branded sleeve,
  the concertina booklet insert and the QR card. Upload the partner's logo (PNG/SVG,
  drag-and-drop or paste); the brand colour is taken from the logo automatically on a
  new project. "Export image" renders the whole sheet as a PNG to send to the client.
- **Band variants**: real #TOGETHERBAND product photography, re-dyed in the browser
  to any SDG cord colour (one click dyes every cord in the edition's Goal colour).
  Clasps: polished and gold are photographed; painted (Humanium Metal lacquered to match
  the cord), rose gold, onyx, rainbow and metallic are
  tinted from the polished photo. Braided uses the Classic photo until a braided shot is added.
- **Costs & impact**: volume tiers, packaging cost, donation % and per-band impact
  (trees, CO₂, meals), plus a quick quote for any quantity.
- **Presentation**: the standard partner deck (mission, impact, materials, product
  slides per variant, packaging, costs table, thank you), re-branded in the partner's
  colour. Present full screen, or Print / Save as PDF (one slide per landscape page).

Projects are saved in the browser. Use **Save / load file** to share a project with a
colleague as a JSON file. The LITGIRLS and Unlock Futures decks are included as sample projects.

## Video Studio

`video.html` is a small video editor for partner promos and social clips, running entirely
in the browser (nothing is uploaded).

- **Media**: import video, photos and music (file picker, drag-and-drop or paste), or use the
  studio photography and band cutouts under *Studio photos*.
- **Timeline**: one video track (clips and photos play in order), a text track and a music track.
  Drag clips to reorder, drag their edges to trim, split at the playhead, duplicate, undo/redo.
  Edges snap to the playhead and to other clips.
- **Per clip**: trim, volume, framing (fill, fit, or fit on a blurred copy for vertical footage),
  slow zoom on photos, crossfade or fade-in transitions, fade to black.
- **Text**: titles, lower thirds (name plus role) and captions, with font, size, colour and position.
- **Project**: 16:9, 9:16, 1:1 or 4:5 at 720p/1080p; a logo watermark; and *Partner brand*, which takes
  the colour (and uploaded logo) of a B2B Studio project.
- **Export** records the edit in real time to MP4 (H.264, where the browser can record it) or WebM.
  Keep the tab in front while it records.

Imported files are kept in the browser's IndexedDB and the edit in localStorage, so a project
survives a reload on the same computer. Shortcuts: Space play, S split, T text, D duplicate,
Delete, ←/→ frame (Shift: 1 s), Ctrl/⌘+Z undo.

## Files

- `index.html` – studio shell and editor
- `assets/js/data.js` – SDG colours, band styles, finishes, defaults, sample partners
- `assets/js/render.js` – band, packaging, slide and cost-table renderers
- `assets/js/app.js` – state, editor bindings, preview, export, presenting
- `assets/css/studio.css` – studio UI and artwork styles
- `assets/img/` – photography from the existing partner decks
- `assets/img/bands/` – product cutouts plus masks (red = cord, green = clasp) used for recolouring
- `tools/build_band_masks.py` – how the cutouts and masks were made
- `video.html`, `assets/js/video.js`, `assets/css/video.css` – the Video Studio
