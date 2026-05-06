# Satellite & Dark Style Variants — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the build system to produce two additional style variants (`style-satellite.json` and `style-dark.json`) alongside the existing `style.json`, plus demo pages for each.

**Architecture:** The existing token resolution pipeline stays untouched. After building the base style, two transform functions clone it and apply color/opacity/visibility overrides by walking the layers array. Each transform is a pure function: `style object → style object`.

**Tech Stack:** Node.js (build script), MapLibre GL JS + OpenLayers (demos), static HTML

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `build.js` | Modify | Add `transformSatellite()`, `transformDark()`, write 3 output files |
| `style-satellite.json` | Create (generated) | Satellite variant output |
| `style-dark.json` | Create (generated) | Dark variant output |
| `demos/maplibre-satellite.html` | Create | MapLibre demo loading satellite style |
| `demos/maplibre-dark.html` | Create | MapLibre demo loading dark style |
| `demos/openlayers-satellite.html` | Create | OpenLayers demo loading satellite style |
| `demos/openlayers-dark.html` | Create | OpenLayers demo loading dark style |
| `README.md` | Modify | Document all three style variants |

---

### Task 1: Add satellite transform to build.js

**Files:**
- Modify: `build.js:247-305` (after layer building, before file write)

The satellite transform hides geographic fills, adds imagery source, adjusts roads/labels for imagery readability.

- [ ] **Step 1: Add the `transformSatellite` function to `build.js`**

Insert this after the existing `// Build layers` section (after line 268) and before the `// Assemble style JSON` section:

```js
// ---------------------------------------------------------------------------
// Satellite variant transform
// ---------------------------------------------------------------------------

const SATELLITE_HIDDEN_PATTERNS = [
  /^base-water-ocean/,
  /^base-bathymetry/,
  /^base-land-fill/,
  /^base-land-use/,
  /^base-land-cover/,
  /^base-water-lake-river-fill/,
  /^base-water-lake-river-intermittent-fill/,
  /^base-water-lake-river-line/,
  /^base-water-lake-river-intermittent-line/,
  /^base-infrastructure/,
  /^buildings-building-part/,
  /^transportation-segment-water-line/,
];

function transformSatellite(style) {
  style.name = "Overture Basemap Satellite";

  style.sources["esri-imagery"] = {
    type: "raster",
    tiles: [
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    ],
    tileSize: 256,
    attribution: "Esri, Maxar, Earthstar Geographics",
    maxzoom: 19,
  };

  const imageryLayer = {
    id: "esri-imagery",
    type: "raster",
    source: "esri-imagery",
    paint: {},
  };

  for (const layer of style.layers) {
    if (layer.id === "background") {
      layer.paint["background-color"] = "hsla(0, 0%, 0%, 0)";
      continue;
    }

    if (SATELLITE_HIDDEN_PATTERNS.some((re) => re.test(layer.id))) {
      layer.layout = layer.layout || {};
      layer.layout.visibility = "none";
      continue;
    }

    // Roads: white @ 65% with dark casing
    if (
      layer.id.match(/^transportation-segment-road-.*-line$/) &&
      !layer.id.includes("motorway") &&
      !layer.id.includes("steps") &&
      !layer.id.includes("pedestrian")
    ) {
      layer.paint["line-color"] = "hsla(0, 0%, 100%, 0.65)";
    }

    if (
      layer.id.includes("steps-line") ||
      layer.id.includes("pedestrian-line")
    ) {
      layer.paint["line-color"] = "hsla(0, 0%, 100%, 0.45)";
    }

    // Overview road (low zoom)
    if (layer.id === "transportation-segment-overview") {
      layer.paint["line-color"] = "hsla(0, 0%, 100%, 0.65)";
    }

    // Road casings: dark for contrast on imagery
    if (
      layer.id.match(/^transportation-segment-road-.*-casing$/) ||
      layer.id === "transportation-segment-overview-casing"
    ) {
      const paint = layer.paint;
      if (Array.isArray(paint["line-color"])) {
        // Step expressions: replace the visible color values
        paint["line-color"] = paint["line-color"].map((v) =>
          typeof v === "string" && v.startsWith("hsl(")
            ? "hsla(0, 0%, 0%, 0.3)"
            : v === "hsla(0, 0%, 0%, 0)"
              ? "hsla(0, 0%, 0%, 0)"
              : v
        );
      } else {
        paint["line-color"] = "hsla(0, 0%, 0%, 0.3)";
      }
    }

    // Motorway: warm tan @ 50%
    if (layer.id === "transportation-segment-road-motorway-line") {
      layer.paint["line-color"] = "hsla(38, 18%, 85%, 0.5)";
    }
    if (layer.id === "transportation-segment-road-motorway-casing") {
      const paint = layer.paint;
      if (Array.isArray(paint["line-color"])) {
        paint["line-color"] = paint["line-color"].map((v) =>
          typeof v === "string" && v.startsWith("hsl(")
            ? "hsla(0, 0%, 0%, 0.4)"
            : v
        );
      }
    }

    // Trunk: same treatment as standard roads
    if (layer.id === "transportation-segment-road-trunk-line") {
      layer.paint["line-color"] = "hsla(0, 0%, 100%, 0.65)";
    }

    // Buildings: white @ 35%, no outline
    if (layer.id === "buildings-building-fill") {
      layer.paint["fill-color"] = "hsla(0, 0%, 100%, 0.35)";
      layer.paint["fill-outline-color"] = "hsla(0, 0%, 0%, 0)";
    }

    // Boundaries: warm yellow
    if (layer.id === "divisions-division-boundary-boundary") {
      const paint = layer.paint;
      if (Array.isArray(paint["line-color"])) {
        paint["line-color"] = paint["line-color"].map((v) => {
          if (v === "hsl(0, 0%, 46%)") return "hsla(48, 80%, 60%, 0.8)";
          if (v === "hsl(0, 0%, 100%)") return "hsla(48, 80%, 60%, 0.5)";
          return v;
        });
      }
    }
    if (layer.id === "divisions-division-boundary-maritime") {
      layer.paint["line-color"] = "hsla(48, 80%, 60%, 0.5)";
    }

    // Rail: light gray @ 50%
    if (
      layer.id === "transportation-segment-rail-line" ||
      layer.id === "transportation-segment-rail-ticks"
    ) {
      layer.paint["line-color"] = "hsla(0, 0%, 80%, 0.5)";
    }

    // Labels: white text with dark halo
    if (layer.id.match(/^transportation-segment-.*-label$/)) {
      layer.paint["text-color"] = "hsl(0, 0%, 100%)";
      layer.paint["text-halo-color"] = "hsla(0, 0%, 0%, 0.7)";
      layer.paint["text-halo-width"] = 1.5;
    }

    if (layer.id === "base-water-lake-river-label") {
      layer.paint["text-color"] = "hsl(190, 90%, 80%)";
      layer.paint["text-halo-color"] = "hsla(0, 0%, 0%, 0.7)";
      layer.paint["text-halo-width"] = 1.5;
    }

    if (layer.id.match(/^divisions-division-.*-label$/)) {
      layer.paint["text-color"] = "hsl(0, 0%, 100%)";
      layer.paint["text-halo-color"] = "hsla(0, 0%, 0%, 0.7)";
      layer.paint["text-halo-width"] = 2;
    }
  }

  // Insert imagery layer right after background
  style.layers.splice(1, 0, imageryLayer);

  return style;
}
```

- [ ] **Step 2: Run `node build.js` to verify no syntax errors**

Run: `node build.js`
Expected: `Wrote ... style.json (79 layers, ...)` — same output as before, no errors. The function is defined but not yet called.

- [ ] **Step 3: Commit**

```bash
git add build.js
git commit -m "feat: add transformSatellite function to build script"
```

---

### Task 2: Add dark transform to build.js

**Files:**
- Modify: `build.js` (insert after the satellite transform function)

The dark transform replaces every color in the style with dark-palette equivalents.

- [ ] **Step 1: Add the `transformDark` function to `build.js`**

Insert after the `transformSatellite` function:

```js
// ---------------------------------------------------------------------------
// Dark variant transform
// ---------------------------------------------------------------------------

const DARK_COLOR_MAP = {
  // Background & terrain
  "hsl(38, 35%, 91%)": "hsl(220, 20%, 12%)",
  "hsl(31, 34%, 95.8%)": "hsl(220, 15%, 16%)",
  "hsl(200, 88%, 72%)": "hsl(220, 25%, 8%)",
  "hsl(200, 98%, 83%)": "hsl(210, 20%, 14%)",
  "hsl(200, 98%, 82%)": "hsl(220, 20%, 12%)",

  // Bathymetry
  "hsl(200, 90%, 74%)": "hsl(220, 25%, 6%)",
  "hsl(200, 91%, 75%)": "hsl(220, 24%, 7%)",
  "hsl(200, 92%, 76%)": "hsl(220, 23%, 8%)",
  "hsl(200, 94%, 78%)": "hsl(220, 23%, 9%)",
  "hsl(200, 95%, 79%)": "hsl(220, 22%, 10%)",
  "hsl(200, 96%, 80%)": "hsl(220, 21%, 10.5%)",
  "hsl(200, 97%, 81%)": "hsl(220, 21%, 11%)",

  // Land use
  "hsl(118, 38%, 88%)": "hsl(140, 15%, 18%)",
  "hsl(118, 38%, 86%)": "hsl(140, 12%, 16%)",
  "hsl(118, 38%, 93%)": "hsl(140, 10%, 17%)",
  "hsl(118, 38%, 91%)": "hsl(140, 8%, 15%)",
  "hsl(48, 42%, 93%)": "hsl(220, 12%, 18%)",
  "hsl(48, 42%, 91%)": "hsl(220, 10%, 16%)",
  "hsl(0, 38%, 95%)": "hsl(220, 8%, 18%)",
  "hsl(0, 38%, 94%)": "hsl(220, 6%, 16%)",
  "hsl(213, 10%, 97%)": "hsl(220, 10%, 15%)",
  "hsl(213, 19%, 96%)": "hsl(220, 8%, 13%)",
  "hsl(75, 28%, 92%)": "hsl(140, 8%, 16%)",
  "hsl(75, 28%, 90%)": "hsl(140, 6%, 14%)",

  // Infrastructure
  "hsl(220, 42%, 92%)": "hsl(220, 15%, 19%)",
  "hsl(220, 42%, 90%)": "hsl(220, 12%, 17%)",
  "hsl(220, 42%, 88%)": "hsl(220, 12%, 17%)",
  "hsl(31, 34%, 93%)": "hsl(220, 12%, 18%)",
  "hsl(31, 34%, 92%)": "hsl(220, 10%, 16%)",

  // Land cover
  "hsl(122, 52%, 76%)": "hsl(140, 12%, 16%)",
  "hsl(48, 52%, 87%)": "hsl(40, 6%, 14%)",
  "hsl(78, 58%, 80%)": "hsl(100, 8%, 15%)",
  "hsl(95, 60%, 79%)": "hsl(120, 10%, 16%)",
  "hsl(62, 62%, 81%)": "hsl(80, 8%, 15%)",
  "hsl(178, 56%, 80%)": "hsl(180, 10%, 14%)",
  "hsl(162, 54%, 76%)": "hsl(160, 10%, 14%)",
  "hsl(138, 48%, 72%)": "hsl(140, 8%, 14%)",
  "hsl(210, 22%, 96%)": "hsl(220, 10%, 18%)",

  // Roads
  "hsl(0, 0%, 100%)": "hsl(220, 10%, 28%)",
  "hsl(213, 19%, 91%)": "hsl(220, 10%, 22%)",
  "hsl(38, 18%, 85%)": "hsl(220, 8%, 32%)",
  "hsl(38, 18%, 77%)": "hsl(220, 8%, 25%)",

  // Buildings
  "hsl(31, 35%, 93%)": "hsl(220, 12%, 19%)",
  "hsl(31, 35%, 91%)": "hsl(220, 10%, 22%)",
  "hsl(31, 35%, 89%)": "hsl(220, 8%, 17%)",

  // Boundaries
  "hsl(0, 0%, 46%)": "hsl(220, 15%, 30%)",

  // Water label
  "hsl(194, 85%, 34%)": "hsl(200, 40%, 50%)",

  // Road/transport labels
  "hsl(38, 18%, 40%)": "hsl(0, 0%, 62%)",

  // Text halos (default style uses white halos — dark needs dark halos)
  "hsla(0, 0%, 100%, 0.7)": "hsla(220, 20%, 12%, 0.8)",
  "hsla(0, 0%, 100%, 0.8)": "hsla(220, 20%, 12%, 0.8)",

  // Division label text
  "hsl(0, 0%, 18%)": "hsl(0, 0%, 65%)",
  "hsl(0, 0%, 57%)": "hsl(0, 0%, 55%)",

  // Rail
  "hsla(38, 38%, 80%, 0.7)": "hsla(220, 10%, 28%, 0.5)",
  "hsla(210, 16%, 82%, 0.4)": "hsla(210, 10%, 28%, 0.3)",
};

function transformDark(style) {
  style.name = "Overture Basemap Dark";

  const json = JSON.stringify(style);
  let result = json;

  // Apply exact color replacements (longest match first to avoid partial matches)
  const sortedKeys = Object.keys(DARK_COLOR_MAP).sort(
    (a, b) => b.length - a.length
  );
  for (const from of sortedKeys) {
    result = result.split(JSON.stringify(from)).join(JSON.stringify(DARK_COLOR_MAP[from]));
  }

  const darkStyle = JSON.parse(result);

  // Fix halo colors that need special treatment
  for (const layer of darkStyle.layers) {
    // Road/transport labels: dark halo matching background
    if (layer.id.match(/^transportation-segment-.*-label$/)) {
      layer.paint["text-halo-color"] = "hsla(220, 20%, 12%, 0.8)";
    }

    // Division labels
    if (layer.id.match(/^divisions-division-.*-label$/)) {
      layer.paint["text-halo-color"] = "hsla(220, 20%, 12%, 0.8)";
    }

    // Water label
    if (layer.id === "base-water-lake-river-label") {
      if (!layer.paint["text-halo-color"]) {
        layer.paint["text-halo-color"] = "hsla(220, 20%, 12%, 0.8)";
        layer.paint["text-halo-width"] = 1;
      }
    }

    // Pedestrian/steps: reduce opacity
    if (
      layer.id.includes("pedestrian-line") ||
      layer.id.includes("steps-line")
    ) {
      layer.paint["line-color"] = "hsla(220, 10%, 28%, 0.5)";
    }

    // Boundary opacity adjustments
    if (layer.id === "divisions-division-boundary-boundary") {
      layer.paint["line-opacity"] = layer.paint["line-opacity"] || 0.4;
      if (Array.isArray(layer.paint["line-opacity"])) {
        // Scale down existing opacity values
        layer.paint["line-opacity"] = layer.paint["line-opacity"].map((v) => {
          if (typeof v === "number" && v > 0 && v <= 1) {
            return Math.round(v * 0.8 * 100) / 100;
          }
          return v;
        });
      }
    }
  }

  return darkStyle;
}
```

- [ ] **Step 2: Run `node build.js` to verify no syntax errors**

Run: `node build.js`
Expected: Same output as before, no errors.

- [ ] **Step 3: Commit**

```bash
git add build.js
git commit -m "feat: add transformDark function to build script"
```

---

### Task 3: Wire up transforms and output all three styles

**Files:**
- Modify: `build.js:275-305` (the "Assemble style JSON" and write section)

Replace the final assembly and write section to produce all three variants.

- [ ] **Step 1: Replace the style assembly and file-write section**

Replace everything from `// Assemble style JSON` through the end of the file with:

```js
// ---------------------------------------------------------------------------
// Assemble base style
// ---------------------------------------------------------------------------

const baseStyle = {
  version: 8,
  name: "Overture Basemap",
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    base: {
      type: "vector",
      url: `pmtiles://${TILE_BASE}/base.pmtiles`,
    },
    buildings: {
      type: "vector",
      url: `pmtiles://${TILE_BASE}/buildings.pmtiles`,
    },
    transportation: {
      type: "vector",
      url: `pmtiles://${TILE_BASE}/transportation.pmtiles`,
    },
    divisions: {
      type: "vector",
      url: `pmtiles://${TILE_BASE}/divisions.pmtiles`,
    },
  },
  layers,
};

// ---------------------------------------------------------------------------
// Generate variants and write all three styles
// ---------------------------------------------------------------------------

function writeStyle(style, filename) {
  const outPath = path.join(__dirname, filename);
  fs.writeFileSync(outPath, JSON.stringify(style, null, 2));
  console.log(`Wrote ${outPath} (${style.layers.length} layers)`);
}

const satelliteStyle = transformSatellite(JSON.parse(JSON.stringify(baseStyle)));
const darkStyle = transformDark(JSON.parse(JSON.stringify(baseStyle)));

writeStyle(baseStyle, "style.json");
writeStyle(satelliteStyle, "style-satellite.json");
writeStyle(darkStyle, "style-dark.json");
```

- [ ] **Step 2: Run the build and verify all three files are created**

Run: `node build.js`
Expected output:
```
Wrote /Users/cholmes/repos/overture-basemap/style.json (79 layers)
Wrote /Users/cholmes/repos/overture-basemap/style-satellite.json (80 layers)
Wrote /Users/cholmes/repos/overture-basemap/style-dark.json (79 layers)
```

The satellite style has 80 layers (79 + the inserted raster layer).

- [ ] **Step 3: Verify style.json is unchanged from before**

Run: `git diff style.json`
Expected: No meaningful changes (formatting may differ due to the rewrite, but content should be identical).

- [ ] **Step 4: Spot-check the satellite style**

Run:
```bash
node -e "
const s = require('./style-satellite.json');
const bg = s.layers.find(l => l.id === 'background');
const img = s.layers.find(l => l.id === 'esri-imagery');
const land = s.layers.find(l => l.id === 'base-land-fill');
const road = s.layers.find(l => l.id === 'transportation-segment-road-residential-line');
const label = s.layers.find(l => l.id === 'divisions-division-country-label');
console.log('background:', bg.paint['background-color']);
console.log('imagery layer exists:', !!img);
console.log('imagery at index:', s.layers.indexOf(img));
console.log('land hidden:', land.layout.visibility);
console.log('road color:', road.paint['line-color']);
console.log('label color:', label.paint['text-color']);
console.log('label halo:', label.paint['text-halo-color']);
"
```

Expected:
```
background: hsla(0, 0%, 0%, 0)
imagery layer exists: true
imagery at index: 1
land hidden: none
road color: hsla(0, 0%, 100%, 0.65)
label color: hsl(0, 0%, 100%)
label halo: hsla(0, 0%, 0%, 0.7)
```

- [ ] **Step 5: Spot-check the dark style**

Run:
```bash
node -e "
const s = require('./style-dark.json');
const bg = s.layers.find(l => l.id === 'background');
const ocean = s.layers.find(l => l.id === 'base-water-ocean-fill');
const road = s.layers.find(l => l.id === 'transportation-segment-road-residential-line');
const park = s.layers.find(l => l.id === 'base-land-use-park-fill');
console.log('background:', bg.paint['background-color']);
console.log('ocean:', ocean.paint['fill-color']);
console.log('road:', road.paint['line-color']);
console.log('park:', park.paint['fill-color']);
console.log('name:', s.name);
"
```

Expected:
```
background: hsl(220, 20%, 12%)
ocean: hsl(220, 25%, 8%)
road: hsl(220, 10%, 28%)
park: hsl(140, 15%, 18%)
name: Overture Basemap Dark
```

- [ ] **Step 6: Commit**

```bash
git add build.js style.json style-satellite.json style-dark.json
git commit -m "feat: build produces all three style variants"
```

---

### Task 4: Create MapLibre satellite demo

**Files:**
- Create: `demos/maplibre-satellite.html`

- [ ] **Step 1: Create the satellite demo file**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Overture Basemap Satellite — MapLibre GL JS</title>
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
  <script src="https://unpkg.com/pmtiles@4.2.1/dist/pmtiles.js"></script>
  <style>
    body { margin: 0; }
    #map { position: absolute; top: 0; bottom: 0; width: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);

    const map = new maplibregl.Map({
      container: "map",
      style: "../style-satellite.json",
      center: [0, 20],
      zoom: 2,
      attributionControl: true,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
  </script>
</body>
</html>
```

- [ ] **Step 2: Open in browser and verify imagery loads with vector overlay**

Run: `npx http-server -p 8090 --cors`
Open: `http://localhost:8090/demos/maplibre-satellite.html`
Expected: Satellite imagery visible, roads and labels drawn on top, no land/water fills.

- [ ] **Step 3: Commit**

```bash
git add demos/maplibre-satellite.html
git commit -m "feat: add MapLibre satellite demo page"
```

---

### Task 5: Create MapLibre dark demo

**Files:**
- Create: `demos/maplibre-dark.html`

- [ ] **Step 1: Create the dark demo file**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Overture Basemap Dark — MapLibre GL JS</title>
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
  <script src="https://unpkg.com/pmtiles@4.2.1/dist/pmtiles.js"></script>
  <style>
    body { margin: 0; }
    #map { position: absolute; top: 0; bottom: 0; width: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);

    const map = new maplibregl.Map({
      container: "map",
      style: "../style-dark.json",
      center: [0, 20],
      zoom: 2,
      attributionControl: true,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
  </script>
</body>
</html>
```

- [ ] **Step 2: Open in browser and verify dark palette**

Open: `http://localhost:8090/demos/maplibre-dark.html`
Expected: Dark navy background, subtle land features, muted roads, readable labels.

- [ ] **Step 3: Commit**

```bash
git add demos/maplibre-dark.html
git commit -m "feat: add MapLibre dark demo page"
```

---

### Task 6: Create OpenLayers satellite demo

**Files:**
- Create: `demos/openlayers-satellite.html`

- [ ] **Step 1: Create the satellite OpenLayers demo**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Overture Basemap Satellite — OpenLayers</title>
  <style>
    body { margin: 0; }
    #map { position: absolute; top: 0; bottom: 0; width: 100%; }
  </style>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ol@10.9.0/ol.css">
</head>
<body>
  <div id="map"></div>
  <script type="module">
    import {apply} from 'https://esm.sh/ol-mapbox-style@13.4.1';
    import {fromLonLat} from 'https://esm.sh/ol@10.9.0/proj';
    import {fetch as pmtilesFetch} from 'https://esm.sh/pmtiles-protocol@1.1.2';

    const map = await apply('map', '../style-satellite.json', {
      transformRequest(url) { return pmtilesFetch(url); },
    });
    map.getView().setCenter(fromLonLat([0, 20]));
    map.getView().setZoom(2);
  </script>
</body>
</html>
```

- [ ] **Step 2: Open in browser and verify**

Open: `http://localhost:8090/demos/openlayers-satellite.html`
Expected: Same satellite view rendered via OpenLayers.

- [ ] **Step 3: Commit**

```bash
git add demos/openlayers-satellite.html
git commit -m "feat: add OpenLayers satellite demo page"
```

---

### Task 7: Create OpenLayers dark demo

**Files:**
- Create: `demos/openlayers-dark.html`

- [ ] **Step 1: Create the dark OpenLayers demo**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Overture Basemap Dark — OpenLayers</title>
  <style>
    body { margin: 0; }
    #map { position: absolute; top: 0; bottom: 0; width: 100%; }
  </style>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ol@10.9.0/ol.css">
</head>
<body>
  <div id="map"></div>
  <script type="module">
    import {apply} from 'https://esm.sh/ol-mapbox-style@13.4.1';
    import {fromLonLat} from 'https://esm.sh/ol@10.9.0/proj';
    import {fetch as pmtilesFetch} from 'https://esm.sh/pmtiles-protocol@1.1.2';

    const map = await apply('map', '../style-dark.json', {
      transformRequest(url) { return pmtilesFetch(url); },
    });
    map.getView().setCenter(fromLonLat([0, 20]));
    map.getView().setZoom(2);
  </script>
</body>
</html>
```

- [ ] **Step 2: Open in browser and verify**

Open: `http://localhost:8090/demos/openlayers-dark.html`
Expected: Same dark palette rendered via OpenLayers.

- [ ] **Step 3: Commit**

```bash
git add demos/openlayers-dark.html
git commit -m "feat: add OpenLayers dark demo page"
```

---

### Task 8: Update README with style variants documentation

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add style variants section and update existing sections**

After the "Hosted Style" section, add a new section showing all three styles. Update the hosted style section to list all three URLs. Add imagery swapping documentation.

Update the "Hosted Style" section to:

```markdown
## Hosted Styles

Use the styles directly from GitHub Pages — no download needed:

| Style | URL |
|-------|-----|
| Default | `https://cholmes.github.io/overture-pmtiles-styles/style.json` |
| Satellite | `https://cholmes.github.io/overture-pmtiles-styles/style-satellite.json` |
| Dark | `https://cholmes.github.io/overture-pmtiles-styles/style-dark.json` |

Point any MapLibre or OpenLayers map at one of these URLs (after registering the PMTiles protocol) and you're done.

## Style Variants

Three styles that form a cohesive family — same data, same layer structure, different visual treatment:

- **Default** — warm sand-and-blue palette for general-purpose mapping
- **Satellite** — vector labels and roads over satellite imagery (Esri World Imagery by default)
- **Dark** — neutral dark backdrop optimized for data visualization overlays
```

Add a new section before "Tile Sources" for swapping imagery:

```markdown
## Swapping Satellite Imagery

The satellite style ships with [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) as the default raster source. To use a different imagery provider, replace the `esri-imagery` source in the style JSON:

**Mapbox Satellite** (requires access token):
```json
"esri-imagery": {
  "type": "raster",
  "tiles": ["https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}@2x.jpg?access_token=YOUR_TOKEN"],
  "tileSize": 512,
  "maxzoom": 22
}
```

**Custom WMS/WMTS:**
```json
"esri-imagery": {
  "type": "raster",
  "tiles": ["https://your-server.com/tiles/{z}/{x}/{y}.png"],
  "tileSize": 256,
  "maxzoom": 18
}
```

The source key is `esri-imagery` but can point to any raster tile endpoint. The vector overlay layers are independent of the imagery source.
```

Update the "Live Demos" section to list all six demos:

```markdown
## Live Demos

Try the basemap in your browser:

- **Default:** [MapLibre GL JS](https://cholmes.github.io/overture-pmtiles-styles/demos/maplibre.html) | [OpenLayers](https://cholmes.github.io/overture-pmtiles-styles/demos/openlayers.html)
- **Satellite:** [MapLibre GL JS](https://cholmes.github.io/overture-pmtiles-styles/demos/maplibre-satellite.html) | [OpenLayers](https://cholmes.github.io/overture-pmtiles-styles/demos/openlayers-satellite.html)
- **Dark:** [MapLibre GL JS](https://cholmes.github.io/overture-pmtiles-styles/demos/maplibre-dark.html) | [OpenLayers](https://cholmes.github.io/overture-pmtiles-styles/demos/openlayers-dark.html)
```

Update the "Rebuilding the Style" → "Rebuild" subsection to note all three outputs:

```markdown
### Rebuild

```bash
node build.js
```

This produces three style files: `style.json`, `style-satellite.json`, and `style-dark.json`.
```

- [ ] **Step 2: Review the README reads well end-to-end**

Run: `cat README.md | head -60`
Verify the structure flows logically.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: document satellite and dark style variants in README"
```

---

### Task 9: Visual verification in browser

**Files:** None (verification only)

Open each demo in a browser to verify the cartographic quality.

- [ ] **Step 1: Start the dev server**

Run: `npx http-server -p 8090 --cors`

- [ ] **Step 2: Check default style is unchanged**

Open: `http://localhost:8090/demos/maplibre.html`
Expected: Warm sand/blue basemap, identical to before.

- [ ] **Step 3: Check satellite style at multiple zoom levels**

Open: `http://localhost:8090/demos/maplibre-satellite.html`
Check at zoom 2 (global view): imagery visible, no land/ocean fills obstructing.
Check at zoom 10 (city level): roads visible with dark casing, labels readable.
Check at zoom 15 (street level): building footprints subtle, street labels clear.

- [ ] **Step 4: Check dark style at multiple zoom levels**

Open: `http://localhost:8090/demos/maplibre-dark.html`
Check at zoom 2: dark navy ocean, slightly lighter land, muted colors.
Check at zoom 10: roads visible but not dominant, parks hint of green.
Check at zoom 15: buildings barely visible, road labels readable.

- [ ] **Step 5: Check OpenLayers variants**

Open both `http://localhost:8090/demos/openlayers-satellite.html` and `http://localhost:8090/demos/openlayers-dark.html`.
Verify they render the same as their MapLibre counterparts.

- [ ] **Step 6: Fix any visual issues found and re-run `node build.js`**

Adjust colors/opacities in `build.js` if anything looks off, rebuild, and refresh.

- [ ] **Step 7: Final commit if any fixes were made**

```bash
git add build.js style-satellite.json style-dark.json
git commit -m "fix: adjust style colors after visual review"
```
