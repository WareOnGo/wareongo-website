import fs from 'node:fs/promises';
import { readWarehouseBuildMaxId } from './lib/warehouse-build.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchAllWarehouses,
  summarize,
  locationTypeCombos,
  summarizeMicromarkets,
  micromarketPath,
  warehouseSlug,
  isListedCity,
  CITY_MIN_LISTINGS,
} from './lib/locations.mjs';
import { fetchBlogs } from './lib/api.mjs';
import { HELD_TYPE_PAGES, hubRedirectTarget } from '../src/lib/listingRoutes.mjs';

const SITE_URL = 'https://wareongo.com';
const today = new Date().toISOString().slice(0, 10);

const STATIC_PATHS = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/listings', changefreq: 'daily', priority: '0.9' },
  { path: '/about-us', changefreq: 'monthly', priority: '0.6' },
  { path: '/careers', changefreq: 'weekly', priority: '0.6' },
  { path: '/casestudies', changefreq: 'monthly', priority: '0.7' },
  { path: '/request-warehouse', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy-policy', changefreq: 'yearly', priority: '0.3' },
  { path: '/terms-of-service', changefreq: 'yearly', priority: '0.3' },
];

// Keep in sync with src/data/caseStudies.tsx.
const CASE_STUDY_SLUGS = [
  'hyderabad-automobile-warehouse',
  'devanahalli-fssai-warehouse',
  'hoskote-royal-enfield-warehouse',
  'hyderabad-fire-compliant-warehouse',
  'kochi-3pl-warehouse',
];


const xmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

function urlEntry(loc, changefreq, priority, lastmod = today) {
  return `  <url>
    <loc>${SITE_URL}${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

// Blog edits carry an editorial date from the CMS. Rebuilding the site alone
// must not make an unchanged article look newly updated to search engines.
export function blogUrlEntry(blog) {
  const timestamp = typeof blog.updated === 'string' ? Date.parse(blog.updated) : NaN;
  const lastmod = Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : null;
  return urlEntry(`/blogs/${blog.slug}`, 'monthly', '0.6', lastmod);
}

// The approved gallery is authoritative, including an explicitly empty one.
// Prefer each photo's WebP, with its own original as the missing-variant fallback.
// Older responses without explicit pairs retain their original photo URLs.
export function warehousePhotos(w, max = 8) {
  const httpUrl = (value) => {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value.trim());
      return ['http:', 'https:'].includes(url.protocol) ? value.trim() : null;
    } catch { return null; }
  };
  const raw = Array.isArray(w.images)
    ? w.images.flatMap((row) => {
      const original = httpUrl(row?.originalUrl);
      return original ? [httpUrl(row.webpUrl) ?? original] : [];
    })
    : (Array.isArray(w.photos) ? w.photos : [])
      .flatMap((value) => typeof value === 'string' ? value.split(/,\s*(?=https?:\/\/)/i) : []);
  const urls = raw
    .map(httpUrl)
    .filter(Boolean);
  return [...new Set(urls)].slice(0, max);
}

// Warehouse URL entry with the Google image-sitemap extension so listing
// photos get indexed by Google Image Search.
export function warehouseUrlEntry(loc, photos, updatedAt) {
  const images = photos
    .map((u) => `    <image:image>\n      <image:loc>${xmlEscape(u)}</image:loc>\n    </image:image>`)
    .join('\n');
  // The API returns the newer warehouse edit or copy generation timestamp.
  // A rebuild alone is not a content change; omit unknown modification dates.
  const timestamp = typeof updatedAt === 'string' ? Date.parse(updatedAt) : NaN;
  const lastmod = Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : null;
  return `  <url>
    <loc>${SITE_URL}${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>${images ? `\n${images}` : ''}
  </url>`;
}

/**
 * Listing hub URLs to advertise, with their priorities. Merged hubs only
 * redirect, so they are left out. PEB/RCC pages name their place page as
 * canonical, so only the held ones (their own canonical) are listed.
 */
export function listingSitemapPaths({ cities, micromarkets, states, cityTypeCombos, stateTypeCombos }, redirects) {
  const typePath = (kind) => (c) => `/listings/${kind}/${c.location.slug}/${c.warehouseType.toLowerCase()}`;
  const entries = [
    ...cities.map((c) => [`/listings/city/${c.slug}`, '0.8']),
    ...micromarkets.map((m) => [micromarketPath(m), '0.8']),
    ...states.map((s) => [`/listings/state/${s.slug}`, '0.7']),
    ...cityTypeCombos.map(typePath('city')).filter((path) => HELD_TYPE_PAGES.includes(path)).map((path) => [path, '0.7']),
    ...stateTypeCombos.map(typePath('state')).filter((path) => HELD_TYPE_PAGES.includes(path)).map((path) => [path, '0.6']),
  ];
  return entries.filter(([path]) => !hubRedirectTarget(redirects, path)).map(([path, priority]) => ({ path, priority }));
}

async function flatten404() {
  // Vercel auto-serves dist/404.html with HTTP 404 for unmatched paths.
  // vite-react-ssg writes nested dist/404/index.html — copy to a flat file too.
  const nested = path.join('dist', '404', 'index.html');
  const flat = path.join('dist', '404.html');
  try {
    await fs.copyFile(nested, flat);
    console.log(`[404] copied ${nested} → ${flat}`);
  } catch (err) {
    console.warn('[404] nested 404 page not found; skipping flatten:', err?.message ?? err);
  }
}

async function main() {
  await flatten404();
  // Straight from the CMS, so a newly published blog reaches the sitemap
  // without anyone remembering to edit a hardcoded list here.
  const blogs = await fetchBlogs();
  const warehouses = await fetchAllWarehouses(await readWarehouseBuildMaxId());
  // Warehouse.indexed = false: the page still builds and renders noindex, so
  // it stays out of the sitemap (and IndexNow, which reads this file). Location
  // counts below still use every live warehouse.
  const indexedWarehouses = warehouses.filter((w) => w.indexed !== false);
  const warehouseEntries = indexedWarehouses.map((w) =>
    warehouseUrlEntry(`/warehouse/${warehouseSlug(w)}`, warehousePhotos(w), w.updatedAt),
  );
  const totalImages = indexedWarehouses.reduce((n, w) => n + warehousePhotos(w).length, 0);
  const allCities = summarize(warehouses, 'city');
  // Thin city pages are delisted, not removed — they still build and return
  // 200, they're just kept out of the sitemap (and the footer). Their /peb and
  // /rcc variants go with them; a city too thin to advertise can't have a
  // type split worth advertising either.
  const cities = allCities.filter(isListedCity);
  const states = summarize(warehouses, 'state');
  const cityTypeCombos = locationTypeCombos(warehouses, 'city').filter((c) => isListedCity(c.location));
  const stateTypeCombos = locationTypeCombos(warehouses, 'state');
  // Micromarkets are unaffected: PARENT_CITY_MIN_LISTINGS (6) already exceeds
  // the city threshold, so every parent city here is a listed one.
  const micromarkets = await summarizeMicromarkets();
  const hubRedirects = JSON.parse(await fs.readFile(new URL('../src/data/listingHubRedirects.json', import.meta.url), 'utf8'));
  const listingPaths = listingSitemapPaths({ cities, micromarkets, states, cityTypeCombos, stateTypeCombos }, hubRedirects);
  const heldTypePages = listingPaths.filter(({ path: listing }) => /\/(peb|rcc)$/.test(listing)).length;
  // Overview pages are noindex and excluded from the sitemap. Still validate
  // their emitted HTML so a loader error cannot silently reach production.
  let overviewCount = 0;
  async function walkOverviews(segments = []) {
    const directory = path.join('dist', 'overview', ...segments);
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    if (segments.length && entries.some((entry) => entry.isFile() && entry.name === 'index.html')) {
      const overviewPath = `/overview/${segments.join('/')}`;
      // React Router can catch a loader error and SSG still writes an HTML
      // error page successfully. Do not deploy that page as a published overview.
      if (segments.length >= 1 && segments.length <= 3) {
        const html = await fs.readFile(path.join(directory, 'index.html'), 'utf8');
        if (!html.includes('id="editorial-title"')) {
          throw new Error(`Overview failed to render: ${overviewPath}. Refusing to publish an error page.`);
        }
      }
      overviewCount++;
    }
    if (segments.length < 3) {
      for (const entry of entries) if (entry.isDirectory()) await walkOverviews([...segments, entry.name]);
    }
  }
  await walkOverviews();

  // Only pages emitted by this build belong in the sitemap. Reading disk
  // keeps it in sync with routes/footer if CMS content changes mid-build.
  const servicePaths = [];
  const serviceDirs = await fs.readdir(path.join('dist', 'services'), { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const directory of serviceDirs.filter(d => d.isDirectory())) {
    const html = await fs.readFile(path.join('dist', 'services', directory.name, 'index.html'), 'utf8');
    if (!html.includes('id="service-title"')) throw new Error(`Service failed to render: /services/${directory.name}`);
    servicePaths.push(`/services/${directory.name}`);
  }
  if (serviceDirs.some(entry => entry.isFile() && entry.name === 'index.html')) {
    const html = await fs.readFile(path.join('dist', 'services', 'index.html'), 'utf8');
    if (!html.includes('id="services-title"')) throw new Error('Services index failed to render.');
    servicePaths.push('/services');
  }

  const entries = [
    ...STATIC_PATHS.map((p) => urlEntry(p.path, p.changefreq, p.priority)),
    ...CASE_STUDY_SLUGS.map((slug) => urlEntry(`/casestudies/${slug}`, 'monthly', '0.7')),
    urlEntry('/blogs', 'monthly', '0.6'),
    ...blogs.map(blogUrlEntry),
    ...servicePaths.sort().map(service => urlEntry(service, 'monthly', '0.7')),
    ...listingPaths.map(({ path: listing, priority }) => urlEntry(listing, 'weekly', priority)),
    ...warehouseEntries,
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join('\n')}
</urlset>
`;
  const outPath = path.join('dist', 'sitemap.xml');
  await fs.writeFile(outPath, xml, 'utf8');
  console.log(
    `[sitemap] wrote ${outPath} — ${entries.length} URLs (${warehouseEntries.length} warehouses w/ ${totalImages} images, ${listingPaths.length} listing hubs incl. ${heldTypePages} held PEB/RCC pages); excluded ${overviewCount} noindex overviews, ${warehouses.length - indexedWarehouses.length} noindex warehouses, ${cityTypeCombos.length + stateTypeCombos.length - heldTypePages} PEB/RCC pages that name their place page as canonical, and merged hubs`,
  );
  console.log(
    `[sitemap] delisted ${allCities.length - cities.length} of ${allCities.length} cities with <${CITY_MIN_LISTINGS} listings (pages still build and return 200): ${allCities
      .filter((c) => !isListedCity(c))
      .map((c) => `${c.slug}(${c.count})`)
      .join(', ')}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[sitemap] generation failed:', err);
    process.exit(1);
  });
}
