# Listing hub URL rules

From the listing hub rank fixes brief (9 December 2026). One page should answer
each main place search; these rules keep Google pointed at it.

## Back pages (`?page=2` and later)

- Each back page is its own canonical (`?page=4` → `?page=4`). Do not point it
  at page one: Google ignored that before 3 October 2026.
- Under "Load more warehouses" sits a row of plain page links
  (`src/components/PageNumberLinks.tsx`), real anchors in the static HTML:
  every page up to seven, otherwise `1 … 4 5 6 … 10`. "1" is always the clean
  URL, never `?page=1`. "Load more" still appends in place.
- Editorial copy is page one only: the CMS header line, the listing summary,
  the overview sections, the FAQ and its schema, and the related-pages block.
  What counts is the page a visit or a page link started on, so scrolling page
  one's feed into page three keeps page one's copy (`ListingViewState.firstPage`).
- No noindex.

## PEB and RCC pages

`/listings/{city|state}/{place}/{peb|rcc}` and their back pages name the place
page as canonical and stay out of the sitemap and footer. The filter chips
still link them. `HELD_TYPE_PAGES` in `src/lib/listingRoutes.mjs` keeps its own
canonical and sitemap entry: Hosur PEB, Kochi PEB and Delhi RCC outranked their
parents on Google's first page. Remove an entry once its parent ranks there.

## Merged hubs

`src/data/listingHubRedirects.json` is the one list of merged and renamed hubs.
Each entry needs a matching 301 in `vercel.json` (`tests/listing-hubs.test.mjs`
checks both). Merged hubs are not built, listed in the sitemap, footer, menu or
search, or linked by breadcrumbs, warehouse pages or state pages; their names
and CMS aliases search to the surviving page.

| From | To |
| --- | --- |
| `/listings/city/goa` (and `/peb`, `/rcc`) | `/listings/state/goa` |
| `/listings/state/chandigarh` (and `/rcc`) | `/listings/city/chandigarh` |
| `/listings/state/delhi`, `/peb`, `/rcc` | `/listings/city/delhi`, `/peb`, `/rcc` |

## Empty location URLs

The middleware (`middleware.ts`, matcher `/listings/:path*`) answers a
`/listings/{city|state}/…` URL with no built page with a 301 to its nearest
built parent: micromarket or PEB/RCC page to its place, city to its state,
then `/listings`. `?page=N` past the last page goes to page one. Built pages,
filtered searches and other paths pass through untouched.

The build writes `dist/listing-route-map.json`
(`scripts/generate-listing-route-map.mjs`) from the catalogue it actually wrote,
so the map and HTML always belong to one deployment. A city's state comes from
`src/data/listingCityStates.json`. Each build adds today's cities to it and
never removes one, so a city that loses its last listing still redirects to its
state. Commit the file when a local build changes it.

## Internal links

- Warehouse pages: "More warehouses in {Micromarket} →" and "All warehouses in
  {City} →" under "Request a callback", from the page's verified breadcrumbs.
- Micromarket pages: "Warehouses near {Micromarket}" after the listings, with
  up to four other micromarket pages in the city (nearest first by their
  listings' map pins, else by listing count) and "All of {City}".
- State pages: "Warehouses by city" lists every city with a listing page,
  busiest first, linking listing pages (never overview pages).
- Footer: By City, By Micro-Market and By State only.

## Checks

`npm run test:listing-routes` covers these rules. `scripts/check-hub-metadata.mjs`
(part of `npm run build`) checks every built hub page's canonical, page links
and back-page content. With a production build in `dist`, the evals harness
(`../wareongo-evals`, `npm run test:redirects`) runs the brief's checks over
HTTP through the real middleware.
