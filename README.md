# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/727aec1c-75e9-4d24-8c03-c4a294d3a55c

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/727aec1c-75e9-4d24-8c03-c4a294d3a55c) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with .

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/727aec1c-75e9-4d24-8c03-c4a294d3a55c) and click on Share -> Publish.

## I want to use a custom domain - is that possible?

We don't support custom domains (yet). If you want to deploy your project under your own domain then we recommend using Netlify. Visit our docs for more details: [Custom domains](https://docs.lovable.dev/tips-tricks/custom-domain/)

## Micromarket overview URLs

### Micromarket ad pages

`/bangalore/peenya` uses `BangaloreLanding` and all its existing components and
responsive styles. Local copy comes from approved CMS `MicromarketAdPage` records
via `GET /ad-pages/micromarkets`. Common benefits, services, audiences, images,
fee FAQ and request CTA copy continue to come from the approved Bangalore CMS content.

All ad routes use one component library: `BangaloreLanding` composes the components
in `src/components/city/`, the shared `WarehouseCard`, `Navbar`,
`TrustedBySection`, `RequestCTASection`, `ad/AdFooter` and contact dialog. Keep visual and
interaction changes in those components and `BangaloreLanding.css`; new market
pages should provide configuration and inventory, without copying JSX or styles.
The local summary, callback note and area cards are the additional
elements specified in the Peenya sample. All ad pages share the bottom-right
WhatsApp button (`src/components/WhatsAppButton.tsx`), with the campaign number and a
message for the current location; every other page gets the same button from
`RootLayout` with the main sales number and a message for the page
(`src/lib/whatsappMessage.ts`). The existing responsive grids, card
sizes, controls, typography and section order remain shared.

To add a Bangalore micromarket, open **CMS → Ad pages → Micromarket ad pages →
New micromarket ad page**, select the inventory market, fill in the local copy,
preview at desktop/mobile sizes, and choose **Save for next build**. Drafts never
create public routes. The build generates both `micromarketAdPages.generated.ts`
and the tiny `micromarketAdPaths.generated.ts` analytics allowlist from approved
records; adding a page requires no route, JSX or CSS registration.

The CMS provides a downloadable JSON Schema and a blank writing template. The
strict contract is mirrored in `scripts/lib/micromarket-ad-content.mjs`: only
local headings, metadata, two area paragraphs, map-card bylines, rent-guide prose and local FAQs
are editable. Identity is fixed from inventory. Use `{listings}` and
`{rentRange}` for live values. Shared settings, callbacks, forms, images and
numeric overrides are rejected by the CMS and build validators.

`src/data/micromarketAdPages.ts` combines that local copy with the shared template.
Code-owned inventory filters, map cameras and comparison markets live in
`src/data/micromarket-ad-layouts/{slug}.json`. New markets default to their city
map and their own inventory rent range. Custom maps remain a developer task;
map markers reference `BANGALORE_MAP_AREAS`.

The optional `map` configuration supplies local Mapbox cameras and each marker's
longitude/latitude. Labels project from those coordinates for all three views.
Set the cameras around the selected markets, then provide `MAPBOX_ACCESS_TOKEN`
in the environment and run `npm run maps:ad-pages -- peenya` (substitute the new
slug with a code-owned layout). Commit the generated WebP assets with the configuration. Rendering keeps
the shared desktop/tablet/mobile dimensions and embedded attribution; no token
or Mapbox request is sent from the page. Omit `map` to reuse the city basemaps.

The southern page centres its cameras on the Hosur Road/Bommasandra and Sarjapur
area. Its approximate marker coordinates use the [GeoNames locality records](https://www.geonames.org/advanced-search.html?country=IN&q=Bengaluru+Urban&startRow=50).
Standard local map headings have a short mobile label; custom CMS headings are
shown as authored on both desktop and mobile.

The loader reads every inventory page per rent market. Cards show built stock,
prefer sheds, and retain real listing photos. Featured cards cover the 5,000 to
15,000, 15,000 to 30,000 and 50,000+ sq ft bands where available. Both grid and featured cards enforce the displayed rent floor and the shared 5,000 sq ft
size floor (`AD_MIN_SIZE`), and show locality names instead of street addresses. The size chips (5,000 to 15,000,
15,000 to 30,000, 30,000 to 50,000 and 50,000+ sq ft) are labelled in code from their bands on every ad page;
micromarket pages show only the bands their inventory has. The CMS chip-label fields other than "All sizes" are no longer shown. Counts
and the rent guide use the full tagged inventory; Peenya's displayed cards also
require an explicit Peenya address and an asking rent of at least ₹25. Rent ranges exclude land/BTS and missing rates,
require at least ten rates, and use the lowest +10% and highest +15%, rounded
down to whole rupees. Peenya retains the requested ₹25 floor. Its upper limit
comes from current inventory (₹80 at implementation), and the hero, table and
FAQ share that value. Production figures refresh with the website build, as
with the other generated inventory pages; failed/incomplete reads fail the build.

Micromarket ads have their own canonical/OG URLs, `noindex,follow`, Organization
schema and a single GA bootstrap first in the generated head. They retain the
shared navbar and the fixed WhatsApp contact used on every ad page. They are
intentionally excluded from the SEO sitemap. `/bangalore` retains its existing
city layout and content, plus the offer line under the H1 (city count rounded
down, and the lowest and highest rents in its CMS rent table). Every ad page shares
the callback line and the form intro's phone wording (the intro without "Share
your details." or its closing full stop), shown below 600px. All ad pages use the compact `AdFooter`: brand,
Privacy Policy, Terms of Service, Login and copyright. Deploy the backend migration/API before enabling the CMS and website builds;
the generator fails if the approved Peenya seed is missing or content is invalid.
The preview at `/preview/ad-pages/micromarket` accepts authenticated CMS messages
in memory, reads fresh inventory, and blocks lead submissions and navigation.
The 14 October handoff adds `/bangalore/hoskote`, `/bangalore/nelamangala`,
`/bangalore/electronic-city-jigani-bommasandra` and `/hosur` through the same
renderer. Hoskote excludes Narsapura; Nelamangala excludes Dobbaspet, Makali and
Peenya. The combined southern page reads the union of Hosur Road, Jigani and
Bommasandra tags, deduplicates listing IDs and excludes Attibele/Bannerghatta.
Hosur reads city-wide stock and renders Tamil Nadu, with its supplied map and
visible OpenFreeMap/OpenMapTiles/OpenStreetMap credit. Its route is registered
only when approved content includes it. A separate city page does not require
a second design or form implementation.

The backend migration `scripts/sql/20261014_area_ad_pages.sql` creates these
four as private drafts without changing Peenya. Approve them after deploying
the compatible backend and preview. The committed content snapshot allows
local review; a production build regenerates routes from approved CMS content.
The handoff's static counts/rents are examples: current inventory drives the
headline, cards and rent table. The mini footer remains on every ad page.

The 17 October review adds `/hyderabad` and `/bangalore/sheds` to the same
renderer. Hyderabad is a city page like Hosur: city-wide stock, Telangana under
each card, "Hyderabad" in the shared service and owner cards, and its own
`streets-v12` map (`public/hyderabad/README.md`). Kompally and Devaryamjal share
one marker; Patancheru's marker hides its count (`showCount: false`). Its local
copy has a single untitled area card (no `area.whoItSuits`) and a rent guide in
titled sections (`rentGuide.sections` instead of `description`). Its cards read
"Kompally · Hyderabad", or "Hyderabad · Telangana" when no area tag applies
(`cardRegion: "city"`); Hosur keeps the state under every card. The shed page
(CMS identity `bengaluru/sheds`) selects every Bangalore listing whose type is
Shed (`inventory.type`), names Bangalore as its place in the template copy, and
reuses the city belt map with eight markers placed by hand. The review's positions
overlapped, so Budigere, Jakkur / Yelahanka and (on phones) Hoskote sit slightly
apart from them, and the Jigani / Bommasandra chip reads "Bommasandra" on desktop,
as on `/bangalore`, because the full name does not fit. Budigere and Kumbalgodu,
which have no curated area photo, show a photo from one of their shed listings.
Its Budigere marker and rent row cover the Budigere, Bidrahalli, Cheemasandra and
Rampura tags. Both layouts set `cardLocalities`, the tags that name a card's
locality. The backend migration `scripts/sql/20261022_hyderabad_sheds_ad_pages.sql`
adds both as private drafts.

Roll these two out in this order: deploy the backend, then the website, apply the
migration, deploy the CMS, and only then approve the drafts. An older backend or
website rejects approved Hyderabad copy, which fails every website build; an older
website renders an approved shed page without its layout (no listings, "in Industrial
Sheds"); and a CMS deployed before the migration can create a blank shed or
Hyderabad record that the migration then leaves in place.

Run `npm run test:ad-pages` and
`npm run test:lead-submissions` when changing this template.

### Editorial overview pages

Published CMS content renders at `/overview/{state}`, `/overview/{state}/{city}`,
and `/overview/{state}/{city}/{micromarket}`. Matching base location listing
pages render the same editorial content below their infinite-scroll grid,
including FAQs, in the initial HTML. Overview pages are noindexed and excluded
from the sitemap; listing pages retain their own canonical and indexing rules.
State comes from the backend's `parentState` / `stateSlug` fields; saved CMS
content keeps its existing city/micromarket key.

Base listing hubs use the matching published CMS `seoTitle`, `h1`, and
`metaDescription` for their page title, main heading, social metadata, and
CollectionPage structured data. Missing or blank fields fall back individually
to generated location copy. CMS metadata remains available when a hub falls
below the inventory threshold for an editorial overview. PEB/RCC variants retain
their construction-specific metadata. Loading headings use the same CMS H1
snapshot. Canonicals, indexing, inventory counts, and the listing summary remain
derived from the listing route.

CMS descriptions should describe the market without fixed inventory counts or
size ranges: those values change independently of editorial copy. The generated
fallback descriptions still use the current build's figures. Content generation
checks published CMS identities before writing snapshots. Duplicate keys and a
micromarket assigned to a different backend parent stop the build with the keys
to correct; published places with no current inventory are reported separately.
After catalogue finalization, the full build reconciles hub routes across the
inventory snapshot, loader manifest and catalogue report, and checks pagination
against each loader’s item count. It then checks every hub and pagination page
against its published CMS snapshot, including social tags, structured data,
canonicals and serialized loader metadata. The result is written to
`dist/cms-hub-metadata-report.json`; rerun it with `npm run check:hub-metadata`.

Dev uses the generated local CMS snapshot. Run `npm run content:overviews` to
refresh published overview content; a running Vite server reloads the changed
modules. Dev startup does not require a successful CMS refresh. Production
builds always refresh these snapshots before rendering HTML.

Deploy the backend with these geography fields before rebuilding this website.
No migration or new required environment variable is needed. For local builds
against a different backend, set both `VITE_API_BASE_URL` (route loaders) and
`WAREONGO_API_BASE` (content generators). A failed CMS content fetch stops the
refresh or build so published content cannot be silently removed.

Validation: `node --test tests/overview-content-fetch.test.mjs`, plus the sibling
`wareongo-evals` behaviour suite and `test:overview` static-build suite.

## Build connection budget and read retries

Static generation renders five pages concurrently. Public warehouse and content
reads retry network failures and HTTP 429/500/502/503/504/520 at most twice, with
backoff and jitter. Other HTTP errors, including 404, return immediately. The
last failure still reaches the existing build guards; it is never replaced by
empty published data. No website environment variable is required for this.

Fresh inventory and prerendered warehouse reads allow five attempts, waiting
5, 10, 20 and 40 seconds plus jitter when no longer `Retry-After` is supplied.
They honour `Retry-After` values up to 60 seconds per wait and stop for longer
cooldowns instead of retrying early. Build 429 logs include the endpoint without
query parameters, cooldown and edge request ID to help diagnose persistent
throttling. These waits remain cancellable, and persistent errors fail the build.

Pagination uses that same three-attempt limit without additional React Query
retries. Its loading skeleton stays visible during automatic retries, and
changing filters cancels both the request and pending backoff. Forms and other
mutations are not retried. Run `npm run test:reads` for the retry checks and the
sibling harness's `listings-loading.spec.ts` for desktop/mobile verification.

## Fresh inventory during website builds

Deploy the backend cache-bypass support before rebuilding the website. No new
credentials or environment variables are required. `npm run build` and
`npm run build:dev` request fresh `/warehouses`, `/locations`, and `/micromarkets`
data during generation and server rendering. The browser keeps its ordinary
cached API requests.

Build requests send `Cache-Control: no-cache, no-store`; the backend skips Redis
reads and writes and acknowledges this with `X-Wareongo-Cache: bypass`. A backend
without that acknowledgement stops the build early with a deployment-order
message. Footer/location generation and sitemap generation use the same bypass.
Route enumeration shares its in-flight warehouse catalogue with other route
loaders, using pages of 500 to keep the number of database reads down.

The warehouse route-map guard still rejects missing or failed details. A warehouse
hidden while a build is already running can still trigger that guard; bypassing
Redis fixes stale cached inventory, not concurrent database edits.

Checks: `npm run test:build-cache` here tests the client contract. In
`../wareongo-evals`, the command with the same name runs the complete build
against a fixture whose cached list contains hidden warehouse 2027, then verifies
that it is absent from generated routes and the sitemap.
