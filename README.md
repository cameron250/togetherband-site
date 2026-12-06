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

## Product Design Studio

`design/` is a separate studio for product spec sheets, starting with the Amazônia Açaí Range | Sateré-Mawé
(from `ACAI_BRACELETS_SPECS`). Each variant is a repeating pattern of seeds (round 0.8 cm,
square 0.7 cm, cylinder 0.9 cm) in the 17 numbered colours, black, natural or metal. The studio
fills each bracelet size with as many seeds as fit after the Humanium Metal bead. The Açaí bands
are stretch bands made in Small (4.7 cm inside diameter) and Medium (5.2 cm), as on togetherband.org. The studio and draws an A4 landscape spec sheet: seed shapes, seed colours,
both bracelets with their diameters, an optional red note, and pieces per bracelet.

- The Açaí range comes with the Classic set (round seeds in one colour plus the metal bead):
  Black, Natural, Goal 13 Green, Goal 17 Blue, Goal 4 Red, Goal 8 Bordeaux, and Multicolour
  (round seeds, each colour 1 to 17 once, with natural seeds spaced evenly between them).
- A variant can use its pattern once and fill the rest with evenly spaced seeds of one kind.
  The numbered
  seed colours follow the UN Goal numbers.
- Paint seeds by picking a shape and colour, then clicking seeds in the pattern or on a bracelet.
- "Shuffle a new mix" makes a random multicolour pattern from the ticked colours and shapes.
- Sizes, seed dimensions and the colour palette are editable under Collection.
- Export a sheet as PNG, or print / save every variant as a PDF, one sheet per page.
- Collections save in the browser; Save / load file shares them as JSON.

## Files

- `index.html` – studio shell and editor
- `assets/js/data.js` – SDG colours, band styles, finishes, defaults, sample partners
- `assets/js/render.js` – band, packaging, slide and cost-table renderers
- `assets/js/app.js` – state, editor bindings, preview, export, presenting
- `assets/css/studio.css` – studio UI and artwork styles
- `assets/img/` – photography from the existing partner decks
- `assets/img/bands/` – product cutouts plus masks (red = cord, green = clasp) used for recolouring
- `tools/build_band_masks.py` – how the cutouts and masks were made
- `design/index.html`, `assets/js/design.js`, `assets/css/design.css` – Product Design Studio
- `assets/img/acai/` – seed photos from the Açaí spec sheets
