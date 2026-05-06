#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const EXPLORE_SITE = path.resolve(__dirname, "../explore-site/components/map");
const RELEASE = "2026-04-15.0";
const TILE_BASE = `https://tiles.overturemaps.org/${RELEASE}`;

// Layers to exclude for basemap use (POIs, addresses, 3D extrusions)
const EXCLUDE_PATTERNS = [
  /^layers\/explore\/places\//,
  /^layers\/explore\/addresses\//,
  /extrusion\.json$/,
];

// ---------------------------------------------------------------------------
// Load token files
// ---------------------------------------------------------------------------

const colors = JSON.parse(
  fs.readFileSync(path.join(EXPLORE_SITE, "tokens/primitive/colors.json"))
);
const fonts = JSON.parse(
  fs.readFileSync(path.join(EXPLORE_SITE, "tokens/primitive/fonts.json"))
);
const semanticExploreColors = JSON.parse(
  fs.readFileSync(
    path.join(EXPLORE_SITE, "tokens/semantic/explore/colors.json")
  )
);
const semanticFonts = JSON.parse(
  fs.readFileSync(path.join(EXPLORE_SITE, "tokens/semantic/fonts.json"))
);
const exploreMode = JSON.parse(
  fs.readFileSync(path.join(EXPLORE_SITE, "tokens/component/explore.json"))
);
const manifest = JSON.parse(
  fs.readFileSync(path.join(EXPLORE_SITE, "layers/explore/manifest.json"))
);

const primitives = { color: colors, font: fonts };

// ---------------------------------------------------------------------------
// Pass 1: Resolve $globals.* in semantic tokens
// ---------------------------------------------------------------------------

function resolveGlobals(val) {
  if (typeof val === "string" && val.startsWith("$globals.")) {
    const parts = val.slice("$globals.".length).split(".");
    let resolved = primitives;
    for (const part of parts) {
      resolved = resolved?.[part];
      if (resolved === undefined) return val;
    }
    return resolved;
  }
  if (val && typeof val === "object" && !Array.isArray(val)) {
    const result = {};
    for (const [k, v] of Object.entries(val)) {
      result[k] = resolveGlobals(v);
    }
    return result;
  }
  if (Array.isArray(val)) {
    return val.map(resolveGlobals);
  }
  return val;
}

const resolvedSemantics = {};
for (const key of Object.keys(semanticExploreColors)) {
  resolvedSemantics[key] = resolveGlobals(semanticExploreColors[key]);
}

const resolvedSemanticFonts = {};
for (const key of Object.keys(semanticFonts)) {
  resolvedSemanticFonts[key] = resolveGlobals(semanticFonts[key]);
}

// ---------------------------------------------------------------------------
// Pass 2: Resolve $semantic.* in component tokens
// ---------------------------------------------------------------------------

function resolveExplore(val) {
  if (typeof val === "string" && val.startsWith("$semantic.")) {
    const parts = val.slice("$semantic.".length).split(".");
    let resolved = resolvedSemantics;
    for (const part of parts) {
      resolved = resolved?.[part];
      if (resolved === undefined) return val;
    }
    return resolved;
  }
  if (typeof val === "string" && val.startsWith("$globals.")) {
    const parts = val.slice("$globals.".length).split(".");
    let resolved = primitives;
    for (const part of parts) {
      resolved = resolved?.[part];
      if (resolved === undefined) return val;
    }
    return resolved;
  }
  if (val && typeof val === "object" && !Array.isArray(val)) {
    const result = {};
    for (const [k, v] of Object.entries(val)) {
      result[k] = resolveExplore(v);
    }
    return result;
  }
  if (Array.isArray(val)) {
    return val.map(resolveExplore);
  }
  return val;
}

const resolvedExplore = {};
for (const key of Object.keys(exploreMode)) {
  resolvedExplore[key] = resolveExplore(exploreMode[key]);
}

// Deep merge semantic fonts into resolved explore tokens
function merge(base, override) {
  if (!override) return base;
  const result = { ...base };
  for (const key of Object.keys(override)) {
    if (
      result[key] &&
      typeof result[key] === "object" &&
      !Array.isArray(result[key]) &&
      typeof override[key] === "object" &&
      !Array.isArray(override[key])
    ) {
      result[key] = merge(result[key], override[key]);
    } else {
      result[key] = override[key];
    }
  }
  return result;
}

const themeTokens = merge(resolvedExplore, resolvedSemanticFonts);

// ---------------------------------------------------------------------------
// Pass 3: Resolve $theme.type.property references in layer specs
// ---------------------------------------------------------------------------

// Map fonts to the 3 variants available at the glyph endpoint
const FONT_MAP = {
  "Noto Sans Bold": "Noto Sans Bold",
  "Noto Sans Bold Italic": "Noto Sans Bold",
  "Noto Sans Italic": "Noto Sans Italic",
  "Noto Sans Light": "Noto Sans Regular",
  "Noto Sans Light Italic": "Noto Sans Italic",
  "Noto Sans Medium": "Noto Sans Regular",
  "Noto Sans Medium Italic": "Noto Sans Italic",
  "Noto Sans Regular": "Noto Sans Regular",
  "Noto Sans SemiCondensed Bold": "Noto Sans Bold",
  "Noto Sans SemiCondensed Bold Italic": "Noto Sans Bold",
  "Noto Sans SemiCondensed Italic": "Noto Sans Italic",
  "Noto Sans SemiCondensed Light": "Noto Sans Regular",
  "Noto Sans SemiCondensed Light Italic": "Noto Sans Italic",
  "Noto Sans SemiCondensed Medium": "Noto Sans Regular",
  "Noto Sans SemiCondensed Medium Italic": "Noto Sans Italic",
  "Noto Sans SemiCondensed Regular": "Noto Sans Regular",
  "PT Mono Regular": "Noto Sans Regular",
};

function mapFont(name) {
  return FONT_MAP[name] || name;
}

function mapFontsInValue(val) {
  if (typeof val === "string" && FONT_MAP[val]) return FONT_MAP[val];
  if (Array.isArray(val)) return val.map(mapFontsInValue);
  if (val && typeof val === "object") {
    const result = {};
    for (const [k, v] of Object.entries(val)) result[k] = mapFontsInValue(v);
    return result;
  }
  return val;
}

function buildExtractExpression(column, key) {
  return [
    "let",
    "str",
    ["to-string", ["get", column]],
    "key",
    `"${key}":"`,
    [
      "let",
      "idx",
      ["index-of", ["var", "key"], ["var", "str"]],
      [
        "case",
        [">=", ["var", "idx"], 0],
        [
          "let",
          "start",
          ["+", ["var", "idx"], ["length", ["var", "key"]]],
          [
            "slice",
            ["var", "str"],
            ["var", "start"],
            ["index-of", '"', ["var", "str"], ["var", "start"]],
          ],
        ],
        "",
      ],
    ],
  ];
}

function resolveLayerSpec(spec) {
  const json = JSON.stringify(spec);
  const resolved = json.replace(/"\$([^"]+)"/g, (match, refPath) => {
    const parts = refPath.split(".");

    if (parts[0].startsWith("extract:")) {
      const column = parts[0].slice("extract:".length);
      const key = parts[1];
      return JSON.stringify(buildExtractExpression(column, key));
    }

    if (parts[0] === "globals") {
      let val = primitives;
      for (let i = 1; i < parts.length; i++) {
        val = val?.[parts[i]];
        if (val === undefined) return match;
      }
      return JSON.stringify(val);
    }

    const theme = parts[0];
    const type = parts[1];
    let val = themeTokens[theme]?.[type];
    if (!val) return match;
    for (let i = 2; i < parts.length; i++) {
      val = val?.[parts[i]];
      if (val === undefined) return match;
    }
    return JSON.stringify(val);
  });
  return JSON.parse(resolved);
}

// ---------------------------------------------------------------------------
// Build layers
// ---------------------------------------------------------------------------

const layers = [];
let excluded = 0;

for (const layerPath of manifest) {
  if (EXCLUDE_PATTERNS.some((re) => re.test(layerPath))) {
    excluded++;
    continue;
  }

  const spec = JSON.parse(
    fs.readFileSync(path.join(EXPLORE_SITE, layerPath))
  );
  const id = layerPath
    .replace(/^layers\/explore\//, "")
    .replace(/\.json$/, "")
    .replace(/\//g, "-");

  layers.push(mapFontsInValue(resolveLayerSpec({ ...spec, id })));
}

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

  // Text halos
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

// ---------------------------------------------------------------------------
// Positron (light gray) variant transform
// ---------------------------------------------------------------------------

const POSITRON_COLOR_MAP = {
  // Background & terrain — cool neutral grays
  "hsl(38, 35%, 91%)": "hsl(0, 0%, 95%)",
  "hsl(31, 34%, 95.8%)": "hsl(0, 0%, 97%)",
  "hsl(200, 88%, 72%)": "hsl(205, 20%, 82%)",
  "hsl(200, 98%, 83%)": "hsl(205, 22%, 86%)",
  "hsl(200, 98%, 82%)": "hsl(205, 20%, 85%)",

  // Bathymetry — subtle blue-gray gradient
  "hsl(200, 90%, 74%)": "hsl(205, 18%, 79%)",
  "hsl(200, 91%, 75%)": "hsl(205, 19%, 80%)",
  "hsl(200, 92%, 76%)": "hsl(205, 19%, 81%)",
  "hsl(200, 94%, 78%)": "hsl(205, 20%, 82%)",
  "hsl(200, 95%, 79%)": "hsl(205, 20%, 83%)",
  "hsl(200, 96%, 80%)": "hsl(205, 20%, 84%)",
  "hsl(200, 97%, 81%)": "hsl(205, 20%, 85%)",

  // Land use — barely tinted grays
  "hsl(118, 38%, 88%)": "hsl(100, 8%, 93%)",
  "hsl(118, 38%, 86%)": "hsl(100, 6%, 91%)",
  "hsl(118, 38%, 93%)": "hsl(100, 5%, 95%)",
  "hsl(118, 38%, 91%)": "hsl(100, 4%, 93%)",
  "hsl(48, 42%, 93%)": "hsl(40, 5%, 94%)",
  "hsl(48, 42%, 91%)": "hsl(40, 4%, 92%)",
  "hsl(0, 38%, 95%)": "hsl(0, 4%, 94%)",
  "hsl(0, 38%, 94%)": "hsl(0, 3%, 93%)",
  "hsl(213, 10%, 97%)": "hsl(0, 0%, 94%)",
  "hsl(213, 19%, 96%)": "hsl(0, 0%, 93%)",
  "hsl(75, 28%, 92%)": "hsl(80, 5%, 93%)",
  "hsl(75, 28%, 90%)": "hsl(80, 4%, 91%)",

  // Infrastructure — neutral grays
  "hsl(220, 42%, 92%)": "hsl(0, 0%, 92%)",
  "hsl(220, 42%, 90%)": "hsl(0, 0%, 90%)",
  "hsl(220, 42%, 88%)": "hsl(0, 0%, 90%)",
  "hsl(31, 34%, 93%)": "hsl(0, 0%, 93%)",
  "hsl(31, 34%, 92%)": "hsl(0, 0%, 91%)",

  // Land cover — whisper of original hue
  "hsl(122, 52%, 76%)": "hsl(110, 8%, 90%)",
  "hsl(48, 52%, 87%)": "hsl(40, 5%, 91%)",
  "hsl(78, 58%, 80%)": "hsl(80, 6%, 91%)",
  "hsl(95, 60%, 79%)": "hsl(90, 6%, 91%)",
  "hsl(62, 62%, 81%)": "hsl(60, 5%, 91%)",
  "hsl(178, 56%, 80%)": "hsl(180, 8%, 90%)",
  "hsl(162, 54%, 76%)": "hsl(160, 7%, 90%)",
  "hsl(138, 48%, 72%)": "hsl(140, 6%, 90%)",
  "hsl(210, 22%, 96%)": "hsl(0, 0%, 96%)",

  // Roads — white on light gray casing
  "hsl(0, 0%, 100%)": "hsl(0, 0%, 100%)",
  "hsl(213, 19%, 91%)": "hsl(0, 0%, 88%)",
  "hsl(38, 18%, 85%)": "hsl(0, 0%, 92%)",
  "hsl(38, 18%, 77%)": "hsl(0, 0%, 85%)",

  // Buildings — light gray
  "hsl(31, 35%, 93%)": "hsl(0, 0%, 91%)",
  "hsl(31, 35%, 91%)": "hsl(0, 0%, 88%)",
  "hsl(31, 35%, 89%)": "hsl(0, 0%, 86%)",

  // Boundaries — medium gray
  "hsl(0, 0%, 46%)": "hsl(0, 0%, 72%)",

  // Water label — muted blue
  "hsl(194, 85%, 34%)": "hsl(205, 30%, 55%)",

  // Road/transport labels — dark gray
  "hsl(38, 18%, 40%)": "hsl(0, 0%, 40%)",

  // Division label text
  "hsl(0, 0%, 18%)": "hsl(0, 0%, 25%)",
  "hsl(0, 0%, 57%)": "hsl(0, 0%, 60%)",

  // Rail — light gray
  "hsla(38, 38%, 80%, 0.7)": "hsla(0, 0%, 75%, 0.6)",
  "hsla(210, 16%, 82%, 0.4)": "hsla(0, 0%, 80%, 0.3)",
};

function transformPositron(style) {
  style.name = "Overture Basemap Positron";

  const json = JSON.stringify(style);
  let result = json;

  const sortedKeys = Object.keys(POSITRON_COLOR_MAP).sort(
    (a, b) => b.length - a.length
  );
  for (const from of sortedKeys) {
    result = result.split(JSON.stringify(from)).join(JSON.stringify(POSITRON_COLOR_MAP[from]));
  }

  const positronStyle = JSON.parse(result);

  for (const layer of positronStyle.layers) {
    // Pedestrian/steps: softer
    if (
      layer.id.includes("pedestrian-line") ||
      layer.id.includes("steps-line")
    ) {
      layer.paint["line-color"] = "hsla(0, 0%, 100%, 0.5)";
    }

    // Boundary opacity — slightly more transparent
    if (layer.id === "divisions-division-boundary-boundary") {
      if (Array.isArray(layer.paint["line-opacity"])) {
        layer.paint["line-opacity"] = layer.paint["line-opacity"].map((v) => {
          if (typeof v === "number" && v > 0 && v <= 1) {
            return Math.round(v * 0.7 * 100) / 100;
          }
          return v;
        });
      }
    }
  }

  return positronStyle;
}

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
// Generate variants and write all styles
// ---------------------------------------------------------------------------

function writeStyle(style, filename) {
  const outPath = path.join(__dirname, filename);
  fs.writeFileSync(outPath, JSON.stringify(style, null, 2));
  console.log(`Wrote ${outPath} (${style.layers.length} layers)`);
}

const satelliteStyle = transformSatellite(JSON.parse(JSON.stringify(baseStyle)));
const darkStyle = transformDark(JSON.parse(JSON.stringify(baseStyle)));
const positronStyle = transformPositron(JSON.parse(JSON.stringify(baseStyle)));

writeStyle(baseStyle, "style.json");
writeStyle(satelliteStyle, "style-satellite.json");
writeStyle(darkStyle, "style-dark.json");
writeStyle(positronStyle, "style-positron.json");
