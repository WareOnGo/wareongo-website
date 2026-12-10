// Listing hub URL rules shared by the browser, the build scripts and the edge
// middleware. Plain ESM with no imports: callers pass in their own data
// (the redirect table, the build's published-page map), so the middleware
// bundle stays small and Node scripts need no JSON import attributes.

/**
 * PEB/RCC pages that keep their own canonical and stay in the sitemap.
 * Each ranks on Google's first page well above its parent hub for the plain
 * place search (Search Console, 9 Nov to 6 Dec 2026). Recheck about three
 * weeks after the parent pages gain their new links; remove an entry once its
 * parent has moved onto Google's first page for that search.
 */
export const HELD_TYPE_PAGES = Object.freeze([
  '/listings/city/hosur/peb',
  '/listings/city/kochi/peb',
  '/listings/city/delhi/rcc',
]);

const TYPE_PAGE = /^(\/listings\/(?:city|state)\/[^/]+)\/(?:peb|rcc)$/;

/** The place page above a PEB/RCC page, or null for any other path. */
export function typePageParent(path) {
  return TYPE_PAGE.exec(path)?.[1] ?? null;
}

/**
 * The canonical path for a listing page when it is not the page itself:
 * PEB/RCC pages (and their back pages) point at the parent's page one.
 */
export function listingCanonicalPath(path) {
  return HELD_TYPE_PAGES.includes(path) ? null : typePageParent(path);
}

/** A retired hub's destination, preserving deeper segments under a retired place. */
export function hubRedirectTarget(redirects, path, search = '') {
  const own = Object.prototype.hasOwnProperty.call(redirects, path) ? redirects[path] : undefined;
  if (own) return own + search;
  const placePath = path.split('/').slice(0, 4).join('/');
  if (placePath === path || !Object.prototype.hasOwnProperty.call(redirects, placePath)) return undefined;
  return redirects[placePath] + path.slice(placePath.length) + search;
}

/** Query keys that make a listing URL an interactive search rather than a catalogue page. */
const SEARCH_KEYS = ['city', 'state', 'micromarket', 'fire', 'type', 'area', 'minSqft', 'maxSqft'];
const SLUG = /^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?$/;

function withoutPage(search) {
  const params = new URLSearchParams(search);
  params.delete('page');
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** One level up: micromarket or PEB/RCC page to its place, city to its state, state to /listings. */
function parentOf(path, cityStates) {
  const [, , kind, slug, sub] = path.split('/');
  if (sub) return `/listings/${kind}/${slug}`;
  const state = kind === 'city' && Object.prototype.hasOwnProperty.call(cityStates, slug) ? cityStates[slug] : null;
  return state ? `/listings/state/${state}` : '/listings';
}

/**
 * Where a /listings URL should permanently redirect, or undefined to serve it.
 *
 * - A retired (merged) hub goes to its surviving page, as vercel.json does.
 * - A published page serves, except ?page=N past its last page, which goes
 *   to page one, and a mixed-case path, which goes to its lowercase page.
 * - A location URL with no published page goes to its nearest published
 *   parent: micromarket or PEB/RCC page to its place, city to its state,
 *   then /listings as the last resort.
 *
 * `routes.pages` maps every published listing path to its page count;
 * `routes.cityStates` maps a city slug to its state slug, including cities
 * that no longer have listings.
 */
export function listingRedirectTarget(pathname, search, routes, redirects) {
  if (!pathname.startsWith('/listings/') || pathname.endsWith('/')) return undefined;
  const path = pathname.toLowerCase();
  const segments = path.split('/');
  if (segments.length < 4 || segments.length > 5 || !['city', 'state'].includes(segments[2])
    || !segments.slice(3).every(segment => SLUG.test(segment))) return undefined;

  const merged = hubRedirectTarget(redirects, path, search);
  if (merged) return merged;

  const pages = routes.pages;
  if (Object.prototype.hasOwnProperty.call(pages, path)) {
    if (path !== pathname) return path + search;
    const params = new URLSearchParams(search);
    const pageValues = params.getAll('page');
    const catalogue = !SEARCH_KEYS.some(key => params.has(key))
      && (!params.has('pageSize') || (params.getAll('pageSize').length === 1 && params.get('pageSize') === '21'));
    if (catalogue && pageValues.length === 1 && /^[1-9]\d*$/.test(pageValues[0])
      && Number(pageValues[0]) > pages[path]) return path + withoutPage(search);
    return undefined;
  }

  // Walk up, following merges, until a published page; never loop.
  const seen = new Set([path]);
  let candidate = parentOf(path, routes.cityStates ?? {});
  while (candidate !== '/listings' && !seen.has(candidate)) {
    seen.add(candidate);
    const target = hubRedirectTarget(redirects, candidate);
    if (target) candidate = target;
    if (Object.prototype.hasOwnProperty.call(pages, candidate)) return candidate + withoutPage(search);
    candidate = parentOf(candidate, routes.cityStates ?? {});
  }
  return '/listings' + withoutPage(search);
}

export function listingRedirect(request, routes, redirects) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return undefined;
  const url = new URL(request.url);
  const destination = listingRedirectTarget(url.pathname, url.search, routes, redirects);
  if (!destination) return undefined;
  return new Response(null, {
    status: 301,
    headers: {
      Location: destination,
      // A place can regain listings, and an empty page can fill again. Keep
      // browsers and the CDN from replaying this answer after a later build.
      'Cache-Control': 'no-store',
      'CDN-Cache-Control': 'no-store',
      'Vercel-CDN-Cache-Control': 'no-store',
    },
  });
}

/**
 * The page-number row under "Load more": every page up to seven; past that,
 * page one, the current page with one either side, and the last page, with
 * gaps between ("1 … 4 5 6 … 10").
 */
export function pageLinkItems(currentPage, totalPages) {
  if (!Number.isSafeInteger(totalPages) || totalPages <= 1) return [];
  const current = Math.min(Math.max(1, currentPage), totalPages);
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = [...new Set([1, current - 1, current, current + 1, totalPages])]
    .filter(page => page >= 1 && page <= totalPages).sort((a, b) => a - b);
  const items = [];
  for (const page of pages) {
    const previous = items.at(-1);
    if (typeof previous === 'number' && page - previous > 1) items.push('gap');
    items.push(page);
  }
  return items;
}
