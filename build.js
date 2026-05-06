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
// Assemble style JSON
// ---------------------------------------------------------------------------

const style = {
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

const outPath = path.join(__dirname, "style.json");
fs.writeFileSync(outPath, JSON.stringify(style, null, 2));
console.log(
  `Wrote ${outPath} (${layers.length} layers, ${excluded} excluded)`
);
