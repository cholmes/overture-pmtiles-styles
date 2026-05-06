# Satellite & Dark Style Variants — Design Spec

Two new MapLibre style variants that form a cohesive family with the existing default basemap.

## Outputs

- `style.json` — default (unchanged)
- `style-satellite.json` — satellite/imagery overlay
- `style-dark.json` — dark data-viz backdrop

## Build System

Single `build.js` produces all three files. The existing token resolution pipeline is unchanged. After building the default style, two transform functions clone and modify it:

1. Token resolution → base style object (existing logic)
2. `transformSatellite(clone(style))` → satellite variant
3. `transformDark(clone(style))` → dark variant
4. Write all three JSON files

Each transform walks `style.layers` and applies color/opacity/visibility overrides based on layer ID patterns and paint property keys. No new token files or resolution passes.

## Satellite Style

### Design intent

Google Maps satellite-style: imagery is the star, vector layers provide navigation context. Same layer structure and road hierarchy as the default so it feels like the same map in a different view mode.

### Imagery source

Ships with Esri World Imagery as default raster source. README documents how to swap in alternatives.

```json
"esri-imagery": {
  "type": "raster",
  "tiles": ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
  "tileSize": 256,
  "attribution": "Esri, Maxar, Earthstar Geographics",
  "maxzoom": 19
}
```

Raster layer inserted at index 1 (after background) so all vector layers draw on top. Background set to transparent.

### Layers hidden

All geographic fill layers are hidden — the imagery provides this information:

- Background (set transparent)
- Land fill, ocean fill, all bathymetry fills
- Lake/river fills
- All land cover (forest, barren, shrub, grass, crop, wetland, mangrove, moss, snow)
- All land use (park, recreation, college, medical, military, cemetery)
- Infrastructure fills (airport, pier, aerialway)
- Infrastructure lines (pier, aerialway)
- Building parts
- Water lines (rivers/streams as line features)

### Layers kept with modifications

**Roads (all classes):**
- Fill: white @ 65% opacity (widths unchanged from default)
- Casing: black @ 30% (provides contrast on any terrain — forest, desert, urban)

**Motorways:**
- Fill: warm tan `hsla(38, 18%, 85%, 0.5)` — echoes default style's motorway color
- Casing: dark brown-black @ 40%

**Buildings:**
- Fill: white @ 35% opacity, no outline
- Building parts: hidden

**Boundaries:**
- Land boundaries: warm yellow `hsla(48, 80%, 60%, 0.8)`, slightly wider stroke
- Maritime: same yellow, dashed

**Rail:**
- Lines + ticks: light gray @ 50%

**Text labels:**
- All road/rail/transport labels: white, dark halo `hsla(0, 0%, 0%, 0.7)` width 1.5
- Water labels: light cyan `hsl(190, 90%, 80%)` with dark halo
- Division labels: white, text halo width 2 for readability
- Text halo color for all: `hsla(0, 0%, 0%, 0.7)`

## Dark Style

### Design intent

Neutral data-visualization backdrop. Near-monochrome so overlaid data (dots, polygons, heatmaps) pops without color competition. Inspired by Carto Dark Matter / Mapbox Dark.

### Color system

Hue 220 (cool navy-blue) anchors the entire palette — echoes the default's hue 200 ocean. Saturation stays below 25% throughout. Lightness differences between adjacent features are 2-4% steps for subtle geographic legibility.

### Background & terrain

| Element | Color |
|---|---|
| Background | `hsl(220, 20%, 12%)` |
| Land | `hsl(220, 15%, 16%)` |
| Ocean | `hsl(220, 25%, 8%)` |
| Bathymetry depth 3000 | `hsl(220, 25%, 6%)` |
| Bathymetry depth 2500 | `hsl(220, 24%, 7%)` |
| Bathymetry depth 2000 | `hsl(220, 23%, 8%)` |
| Bathymetry depth 1500 | `hsl(220, 23%, 9%)` |
| Bathymetry depth 1000 | `hsl(220, 22%, 10%)` |
| Bathymetry depth 500 | `hsl(220, 21%, 10.5%)` |
| Bathymetry depth 100 | `hsl(220, 21%, 11%)` |
| Bathymetry depth 0 | `hsl(220, 20%, 12%)` |
| Lakes/Rivers fill | `hsl(210, 20%, 14%)` |
| Water labels | `hsl(200, 40%, 50%)` |

### Roads

| Road type | Fill | Casing |
|---|---|---|
| All standard roads | `hsl(220, 10%, 28%)` | `hsl(220, 10%, 22%)` |
| Motorway | `hsl(220, 8%, 32%)` | `hsl(220, 8%, 25%)` |
| Pedestrian/steps | `hsla(220, 10%, 28%, 0.5)` | transparent |

### Land use

All desaturated, low contrast against land:

| Type | Color |
|---|---|
| Parks | `hsl(140, 15%, 18%)` |
| Recreation | `hsl(140, 10%, 17%)` |
| College | `hsl(220, 12%, 18%)` |
| Medical | `hsl(220, 8%, 18%)` |
| Military | `hsl(220, 10%, 15%)` |
| Cemetery | `hsl(140, 8%, 16%)` |

### Land cover

Whisper of color, very muted:

| Type | Color |
|---|---|
| Forest | `hsl(140, 12%, 16%)` |
| Grass | `hsl(120, 10%, 16%)` |
| Shrub | `hsl(100, 8%, 15%)` |
| Crop | `hsl(80, 8%, 15%)` |
| Barren | `hsl(40, 6%, 14%)` |
| Wetland | `hsl(180, 10%, 14%)` |
| Mangrove | `hsl(160, 10%, 14%)` |
| Moss | `hsl(140, 8%, 14%)` |
| Snow | `hsl(220, 10%, 18%)` |

### Buildings

- Fill: `hsl(220, 12%, 19%)`
- Outline: `hsl(220, 10%, 22%)`

### Boundaries

- Country/region: `hsl(220, 15%, 30%)` @ 40% opacity
- County: `hsl(220, 15%, 30%)` @ 30% opacity
- Maritime: `hsl(220, 15%, 25%)` dashed

### Infrastructure

- Airport: `hsl(220, 15%, 19%)`
- Pier: `hsl(220, 12%, 18%)`
- Aerialway: `hsl(220, 12%, 18%)`

### Text & labels

- Road/rail labels: `hsl(0, 0%, 62%)`, halo `hsla(220, 20%, 12%, 0.8)`
- Division labels: `hsl(0, 0%, 55%)`, halo same
- Country labels: `hsl(0, 0%, 65%)` for hierarchy
- All text halo width: 1

## Demo Pages

Six demo HTML files total:

- `demos/maplibre.html` (existing)
- `demos/maplibre-satellite.html`
- `demos/maplibre-dark.html`
- `demos/openlayers.html` (existing)
- `demos/openlayers-satellite.html`
- `demos/openlayers-dark.html`

Each demo follows the same pattern as existing demos, loading the corresponding style JSON. The satellite demos include a note about Esri attribution requirements.

## README updates

- Document the three style variants with screenshots
- Include a section on swapping imagery sources for the satellite style (Esri, Bing, Mapbox Satellite as examples)
- Note that all three styles share the same tile sources and layer structure

## Family coherence

All three styles share:
- Same 79-layer structure (satellite hides some via opacity 0 / visibility none)
- Same road hierarchy and width progressions
- Same label zoom ranges and text size interpolations
- Same font stack (Noto Sans via OpenFreeMap glyphs)
- Same source configuration (PMTiles from Overture, satellite adds Esri raster)

The personality changes but the information architecture stays constant.
