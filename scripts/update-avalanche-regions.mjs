// Fetches the avalanche warning regions from the Varsom API and writes the
// two files the app uses:
//
// - src/assets/json/avalanche-regions.json: ID, name and type (A/B) per
//   region, sorted by ID. Imported by WarningService and the region filter.
// - src/assets/json/avalanche-region-polygons.json: a GeoJSON FeatureCollection
//   with one Polygon feature per region, lng/lat rounded to 5 decimals (about
//   1 m). Fetched at runtime by the region-in-view worker and the map's region
//   outlines, never imported. It ends in .json, not .geojson, because IIS
//   (regobs.no) only serves file extensions it has a MIME type for.
//
// Usage: node scripts/update-avalanche-regions.mjs
//
// The script prints no summary of what changed: review the git diff of the
// generated files.

import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Same API as settings.services.warning.Snow.apiUrl in src/settings.ts
const API_URL = 'https://api01.nve.no/hydrology/forecast/avalanche/v4.0.2/api/Region';
const DECIMALS = 5;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const jsonDir = join(root, 'src/assets/json');

const response = await fetch(API_URL, { headers: { Accept: 'application/json' } });
if (!response.ok) {
  throw new Error(`${API_URL} answered ${response.status} ${response.statusText}`);
}
const apiRegions = await response.json();
if (!Array.isArray(apiRegions) || apiRegions.length === 0) {
  throw new Error(`${API_URL} returned no regions`);
}

const regions = apiRegions
  .map((r) => {
    if (r.TypeName !== 'A' && r.TypeName !== 'B') {
      throw new Error(`Region ${r.Id} has unknown type ${r.TypeName}`);
    }
    if (!Array.isArray(r.Polygon) || r.Polygon.length !== 1) {
      throw new Error(`Region ${r.Id} has ${r.Polygon?.length ?? 0} polygon rings, expected 1`);
    }
    return { id: r.Id, name: r.Name, type: r.TypeName, ring: toLngLatRing(r.Id, r.Polygon[0]) };
  })
  .sort((a, b) => a.id - b.id);

const regionList = regions.map(({ id, name, type }) => ({ id, name, type }));

const featureCollection = {
  type: 'FeatureCollection',
  features: regions.map(({ id, name, type, ring }) => ({
    type: 'Feature',
    properties: { id, name, type },
    geometry: { type: 'Polygon', coordinates: [ring] },
  })),
};

writeJson('avalanche-regions.json', JSON.stringify(regionList, null, 2));
// One feature per line keeps the diff readable without spreading every point over its own line
writeJson(
  'avalanche-region-polygons.json',
  `{"type":"FeatureCollection","features":[\n${featureCollection.features.map((f) => JSON.stringify(f)).join(',\n')}\n]}`
);

/** The API gives a ring as "lat,lng lat,lng ..."; GeoJSON wants [lng, lat] and a closed ring. */
function toLngLatRing(id, polygon) {
  const ring = polygon
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [lat, lng] = pair.split(',').map(Number);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error(`Region ${id} has an invalid point "${pair}"`);
      }
      return [round(lng), round(lat)];
    });
  const [first, last] = [ring[0], ring[ring.length - 1]];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([...first]);
  }
  if (ring.length < 4) {
    throw new Error(`Region ${id} has only ${ring.length} points`);
  }
  return ring;
}

function round(value) {
  return Number(value.toFixed(DECIMALS));
}

function writeJson(fileName, text) {
  writeFileSync(join(jsonDir, fileName), `${text}\n`);
}
