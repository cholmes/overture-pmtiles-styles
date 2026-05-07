# Overture Basemap

A ready-to-use [MapLibre style JSON](https://maplibre.org/maplibre-style-spec/) for rendering [Overture Maps](https://overturemaps.org/) vector tiles as a clean base map. Works with MapLibre GL JS, OpenLayers (via ol-mapbox-style), and any renderer that supports the MapLibre style spec.

Huge thanks to the [Overture Maps Foundation](https://overturemaps.org/) for building the beautiful map style in their [Explorer](https://explore.overturemaps.org/) and for making both the data and tiles freely available. This project simply extracts that styling into a standalone file anyone can drop into their mapping application, and then 3 variations on that core for use with satellite imagery or data visualization.

## Hosted Styles

Use the styles directly from GitHub Pages — no download needed:

| Style | URL |
|-------|-----|
| Default | `https://cholmes.github.io/overture-pmtiles-styles/style.json` |
| Satellite | `https://cholmes.github.io/overture-pmtiles-styles/style-satellite.json` |
| Dark | `https://cholmes.github.io/overture-pmtiles-styles/style-dark.json` |
| Positron | `https://cholmes.github.io/overture-pmtiles-styles/style-positron.json` |

Point any MapLibre or OpenLayers map at one of these URLs (after registering the PMTiles protocol) and you're done.

## Style Variants

Four styles that form a cohesive family — same data, same layer structure, different visual treatment:

- **Default** — warm sand-and-blue palette for general-purpose mapping
- **Satellite** — vector labels and roads over satellite imagery (Esri World Imagery by default)
- **Dark** — neutral dark backdrop optimized for data visualization overlays
- **Positron** — light gray, desaturated palette optimized for data visualization overlays

## What's Included

**79 layers** covering:

- Background, land, and ocean
- Bathymetry (ocean depth shading)
- Land cover (forest, grass, crops, wetland, snow, etc.)
- Land use (parks, hospitals, universities, cemeteries, military)
- Infrastructure (airports, piers, aerialways)
- Water bodies and waterway labels
- Roads (all classes from pedestrian to motorway, with casings and labels)
- Rail lines and labels
- Buildings (2D footprints)
- Administrative boundaries and division labels (country, region, county, locality)

**Excluded** (too noisy for a base layer): place/POI symbols, address labels, 3D building extrusions.

## Quick Start

See it running — each demo includes a style switcher for Default, Satellite, and Dark variants:

- [MapLibre demo](https://cholmes.github.io/overture-pmtiles-styles/demos/maplibre.html)
- [OpenLayers demo](https://cholmes.github.io/overture-pmtiles-styles/demos/openlayers.html)

### MapLibre GL JS

The tiles are served as [PMTiles](https://pmtiles.io/), so you need to register the PMTiles protocol before creating the map.

```html
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<script src="https://unpkg.com/pmtiles@4.2.1/dist/pmtiles.js"></script>

<div id="map" style="width: 100%; height: 100vh;"></div>

<script>
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  const map = new maplibregl.Map({
    container: "map",
    style: "https://cholmes.github.io/overture-pmtiles-styles/style.json",
    center: [0, 20],
    zoom: 2,
  });
</script>
```

### OpenLayers

OpenLayers uses [ol-mapbox-style](https://github.com/openlayers/ol-mapbox-style) to apply the style and [pmtiles-protocol](https://github.com/nicholasjsmith/pmtiles-protocol) to handle PMTiles URLs.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ol@10.9.0/ol.css">

<div id="map" style="width: 100%; height: 100vh;"></div>

<script type="module">
  import {apply} from 'https://esm.sh/ol-mapbox-style@13.4.1';
  import {fromLonLat} from 'https://esm.sh/ol@10.9.0/proj';
  import {fetch as pmtilesFetch} from 'https://esm.sh/pmtiles-protocol@1.1.2';

  const map = await apply('map', 'https://cholmes.github.io/overture-pmtiles-styles/style.json', {
    transformRequest(url) { return pmtilesFetch(url); },
  });
  map.getView().setCenter(fromLonLat([0, 20]));
  map.getView().setZoom(2);
</script>
```

### npm / Bundler

If you're using a bundler (Vite, webpack, etc.), install the dependencies:

```bash
npm install maplibre-gl pmtiles
```

```js
import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import "maplibre-gl/dist/maplibre-gl.css";
import style from "./style.json";

const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);

const map = new maplibregl.Map({
  container: "map",
  style,
});
```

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

## Tile Sources

The style uses Overture Maps PMTiles hosted at `https://tiles.overturemaps.org/{release}/`:

| Source | Contents |
|--------|----------|
| `base` | Land, water, bathymetry, land cover, land use, infrastructure |
| `buildings` | Building footprints |
| `transportation` | Roads, rail, waterways |
| `divisions` | Administrative boundaries and labels |

The current style is pinned to the **2026-04-15.0** release.

## Fonts

Labels use Noto Sans (Regular, Bold, Italic) served as PBF glyphs from [OpenFreeMap](https://openfreemap.org/). No font setup is needed on your end.

## Rebuilding the Style

The style is generated from the [Overture Maps Explorer](https://github.com/OvertureMaps/explore-site) source. To rebuild after the explorer updates its styling:

### Prerequisites

Clone the explore-site repo as a sibling directory:

```
parent/
  explore-site/           <-- https://github.com/OvertureMaps/explore-site
  overture-pmtiles-styles/
```

### Update to a new tile release

Edit the `RELEASE` constant at the top of `build.js`:

```js
const RELEASE = "2026-04-15.0";  // change to the new release version
```

You can find the latest release version at the [Overture Maps STAC catalog](https://stac.overturemaps.org/catalog.json).

### Rebuild

```bash
node build.js
```

This produces four style files: `style.json`, `style-satellite.json`, `style-dark.json`, and `style-positron.json`.

The build reads the token files and layer definitions from the explore-site repo, resolves all style tokens, maps fonts to available glyph variants, excludes POI/address/extrusion layers, and writes the default `style.json`. The satellite and dark variants are generated as post-processing transforms of the default style.

### What the build does

The explorer uses a 3-tier token system (primitive colors/fonts → semantic theme tokens → component tokens) with `$globals.*`, `$semantic.*`, and `$theme.type.property` references throughout its layer definitions. The build script runs the same resolution passes as the explorer's runtime code, then outputs a fully-resolved MapLibre style with no token references remaining.

## Live Demos

Try the basemap in your browser — each demo includes a style switcher for Default, Satellite, and Dark variants:

- [MapLibre GL JS demo](https://cholmes.github.io/overture-pmtiles-styles/demos/maplibre.html)
- [OpenLayers demo](https://cholmes.github.io/overture-pmtiles-styles/demos/openlayers.html)

Or run them locally:

```bash
npx http-server -p 8090 --cors
# then open http://localhost:8090/demos/maplibre.html
```

## License

The style definition is derived from the [Overture Maps Explorer](https://github.com/OvertureMaps/explore-site). Overture Maps data is available under the [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/) license.
