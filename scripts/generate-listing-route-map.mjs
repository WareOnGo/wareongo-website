import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const CITY_STATES_FILE = 'src/data/listingCityStates.json';

/**
 * The middleware's view of this deployment: every published /listings page
 * with its page count, read from the catalogue the build actually wrote, and
 * the city → state table that lets an emptied city redirect to its state.
 */
export async function generateListingRouteMap(dist = 'dist', cityStatesFile = CITY_STATES_FILE) {
  const report = JSON.parse(await fs.readFile(path.join(dist, 'catalogue-build-report.json'), 'utf8'));
  const pages = {};
  for (const entry of report.pages) {
    if (entry.path !== '/listings' && !entry.path.startsWith('/listings/')) continue;
    if (!Number.isSafeInteger(entry.totalPages) || entry.totalPages < 1) throw new Error(`Invalid page count for ${entry.path}`);
    // Only pages whose every back page was written; a missing file must fail
    // the build rather than let the middleware vouch for a 404.
    for (let page = 1; page <= entry.totalPages; page++) {
      await fs.access(path.join(dist, '__catalogue', entry.path, String(page), 'index.html'));
    }
    pages[entry.path] = entry.totalPages;
  }
  if (!Object.keys(pages).some(page => page.startsWith('/listings/city/'))) {
    throw new Error('No published city listing pages; refusing to emit an empty listing route map');
  }
  const cityStates = JSON.parse(await fs.readFile(cityStatesFile, 'utf8'));
  const json = JSON.stringify({ pages, cityStates });
  await fs.writeFile(path.join(dist, 'listing-route-map.json'), json + '\n');
  console.log(`[listing-routes] ${Object.keys(pages).length} published listing pages, ${Object.keys(cityStates).length} city parents, ${Buffer.byteLength(json)} bytes`);
  return { pages, cityStates };
}

/** Today's city → state pairs, by majority of each city's listings, over the ones already known. */
export function mergeCityStates(known, warehouses, canonicalize, slugify) {
  const votes = new Map();
  for (const w of warehouses) {
    const city = canonicalize(w.city, 'city');
    const state = canonicalize(w.state, 'state');
    if (!city || !state) continue;
    const citySlug = slugify(city);
    const stateSlug = slugify(state);
    if (!citySlug || !stateSlug) continue;
    const counts = votes.get(citySlug) ?? new Map();
    counts.set(stateSlug, (counts.get(stateSlug) ?? 0) + 1);
    votes.set(citySlug, counts);
  }
  const merged = { ...known };
  for (const [city, counts] of votes) {
    merged[city] = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  }
  return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  generateListingRouteMap().catch((error) => {
    console.error('[listing-routes]', error.message);
    process.exitCode = 1;
  });
}
