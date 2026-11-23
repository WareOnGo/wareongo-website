# GA4 section views

`section_view` records which parts of a page people actually see, on every public page type. It complements Google's automatic `scroll` event, which only reports one threshold (90% of the page) and stays enabled.

## Event

| Field | Meaning |
| --- | --- |
| `section_id` | Stable snake_case id of the block, from the vocabulary below. The same role uses the same id on every page type, so reach compares across pages with `page_type`. |
| `section_position` | 1-based document order among the marked blocks rendered in the current layout when the view was recorded. Not registered in GA4, so it is visible only in DebugView or a BigQuery export. It shifts when conditional blocks are absent or load later (listing breaks), so it is not an identifier. |
| Page context | The usual `page_type`, `page_path`, `page_location`, `page_title`, `page_referrer` from the shared analytics owner. |

**A view counts** when at least half of the block is on screen, or, for a block taller than the screen, when it fills at least half the viewport, **continuously for one second in a foreground tab** (the 50%-for-one-second viewability rule; `listing_impression` uses the same 50% share). Flinging past a block, a background tab, and hidden or collapsed blocks do not count.

**Once per page view.** Each `section_id` reports at most once until the sanitized page URL changes, which is also when Google records a new history `page_view`. Leaving and returning to a block in the same view does not repeat it; Back to a page starts a new view. Listing paging (`page=N`), which keeps the same sanitized URL, does not reset it. The boundary is applied when PageHead records the new page (`recordAnalyticsPage` fires `wareongo:analytics-page`), so a query-only navigation that leaves the DOM and scroll position unchanged still starts a new view.

The event waits until the analytics page context describes the current URL, so a block never reports under the previous route's title or path. Views before React hydrates are not recorded; a block still on screen after hydration counts then.

## Marking a block

Add `data-analytics-section="<id>"` to the element that bounds the block. Reuse an id below when the block plays the same role; otherwise add a new snake_case id (≤ 40 characters) and list it here. Marked blocks may nest (a hero wrapper around a form and listings marks the inner blocks). Anything inside `[data-analytics-sections="off"]` is ignored; the pending-navigation skeleton overlay uses this.

Every visible `<section>` on a public page must be marked, sit inside a marked block, or wrap marked blocks. The browser suite enforces this, so a new unmarked section fails it.

Implementation: [sectionViews.ts](../src/lib/sectionViews.ts), started by [AnalyticsInteractions](../src/components/AnalyticsInteractions.tsx) for every route.

## Vocabulary by page type

| Page type(s) | Section ids, in page order |
| --- | --- |
| All pages with the site or ad footer | `footer` |
| `home` | `hero`, `what_we_stand_for`, `trusted_by`, `how_it_works`, `edge`, `featured_listings`, `request_cta`, `faq` |
| `about_us` | `hero`, `trusted_by`, `what_we_do`, `founders`, `built_so_far`, `request_cta` (the "Let's Talk" block) |
| `request` | `direct_contact`, `request_form` |
| `blogs` | `hero`, `featured_article`, `starter_guides`, `blog_list`, `request_cta` |
| `blog` | `hero`, `article_body` (containing `summary`, `article_end`, `faq`), `related_blogs`, `request_cta` |
| `casestudies` | `hero`, `stats`, `case_study_list`, `request_cta` |
| `case_study` | Story: `hero`, `summary`, `article_body`. Deal card: `hero`, `deal_card`. Both: `faq`, `case_study_nav`, `related_links`, `request_cta` |
| `service` | `hero`, `article_body`, `faq`, `request_cta` |
| `careers` | `hero`, `open_positions`, `culture`, `career_interest` |
| `privacy_policy`, `terms_of_service` | `article_body` |
| `listings`, `location_listings` | `hero`, `results` (the loaded card grid only, never its skeleton, error or empty state; contains `listing_break_shortlist`, `listing_break_micromarkets`, `listing_break_callback`), then on location pages either `overview_intro` and the overview blocks below including `request_cta`, or `faq` |
| `overview` | City and micromarket: `hero`, `results`, `market`, `corridors`, `rents`, `inventory_band`, `specifications`, `compliance`, `faq`, `related_pages`, `request_cta`. State: `hero`, `market`, `cities`, `results`, then the same blocks from `rents` (`cities` is state-only; conditional blocks are absent without content) |
| `warehouse_detail` | `gallery`, `hero`, `quick_stats`, `contact_actions`, `location_map`, `specifications`, `about_warehouse`, `faq`, `related_warehouses` |
| `bangalore`, `micromarket_ad` | `hero`, `enquiry_form`, `featured_listings`, `trusted_by`, `benefits`, `available_listings`, `locations`, `area_guide`, `request_cta`, `services`, `audiences`, `rent_guide`, `faq` |
| `login`, 404 (`other`), route errors, unauthorized | `login`, `not_found`, `error`, `unauthorized` |

Conditional blocks (an FAQ with no questions, related lists with no entries, editorial blocks without content) are absent when not rendered. The admin panel and user dashboard are wrapped in `data-analytics-sections="off"`, so their shared footer does not report. CMS previews never send analytics.

## GA4 Admin, still required

These are account tasks, not website changes. No GA4 settings were changed.

1. **Done 24 November 2026:** `section_id` ("Section ID") and `page_type` are registered as event-scoped custom dimensions, confirmed through the GA4 metadata API. `section_position` is deliberately not registered.
2. Keep Enhanced Measurement **scrolls** enabled if the 90% signal is still wanted; `section_view` does not replace or duplicate it.
3. Useful reports: an Exploration filtered to **Event name = `section_view`** with `page_type` × `section_id` and users or event count. Always filter by event name: `cta_click` also sends a `section_id` (the anchor of an in-page link, such as `how-it-works`), which shares the same registered dimension. GA4's automatic `page_view` does not carry `page_type`, so compare sections within one page type against its first block (usually `hero`) rather than dividing by page views. A funnel exploration on `section_view` with ordered ids for one page type gives drop-off down the page. The WareOnGo connector's `section_reach` report returns this table.
4. After deployment, confirm in DebugView that scrolling the homepage produces one `section_view` per block.

## Validation — 24 November 2026

No test traffic reached GA4. The dev-server suite runs in the analytics test mode: commands land in `window.dataLayer`, gtag.js is never loaded, the fixture backend aborts every off-machine request, and each test asserts that no request to a Google analytics or ads host was even attempted. The transport check loads Google's real tag against a local production bundle; every collection request is fulfilled locally with a 204, and all other Google requests are aborted.

- `npm run test:analytics`: 31 unit checks. They cover the visibility geometry, and a jsdom state-machine suite with a fake clock and observer. That suite checks the one-second dwell, once per page view, leaving and returning, `off` zones, invalid ids, rendered-only positions, background tabs, cleanup, waiting for PageHead context, a new page view with identical DOM and no scroll, and stripped `page=N` params. All 350 repository unit checks pass.
- `wareongo-evals/tests/specs/section-views.spec.ts`: 26 browser checks.
  - Desktop: home, about, request, blog index and article, case-study index and story, careers, privacy, terms, listings, location listings, editorial overview, warehouse detail, Bangalore, a micromarket ad page, the Hosur city ad page, login and 404.
  - Mobile: home, blog article, Bangalore and the micromarket ad page.
  - Each check reads the page block by block. It asserts that every rendered marked block reports exactly once with the page's own `page_type`/`page_path`/title, that no other parameters are sent, and that every visible `<section>` is covered by a marker.
  - Rule checks: flinging past blocks, under one second on screen and a background tab do not count; returning within a page view does not repeat; SPA navigation and Back start new page views with the destination's context.
  - A held filter request keeps the listing skeleton on screen for 2.5 s without reporting `results`; the loaded cards then report it once.
- The existing `analytics`, `bangalore-analytics`, `careers` and `listing-breaks` suites ran alongside: 72 of 73 browser checks passed. The failure is `uncached pagination keeps its existing analytics…`. It waits for a "Pagination" nav that `/listings` no longer renders since it moved to infinite scroll, so it is stale and unrelated.
- `playwright.analytics-transport.config.ts` with `EVAL_PREVIEW_OUT_DIR` set to an isolated `vite build`: all three transport checks passed on every run. The homepage sent one `page_view`, Google's own `scroll`, and nine `section_view` hits (`hero` 1 through `footer` 9) with `ep.section_id`, `epn.section_position` and `ep.page_type=home`. The existing Home → About → Listings → Back check still produced exactly four page views.
- Application TypeScript check and ESLint on every changed file passed.
- An independent code review found no blockers. Its should-fix items are resolved: the overview CTA panel and About "Let's Talk" block are now `request_cta`; `results` is the loaded card grid; the page-view boundary follows PageHead's recorded page; ids are validated; startup cannot throw into the app; internal pages are excluded.

Not covered locally: the static (SSG) production build. Locally only the SPA bundle was built, because the full build publishes images and pings IndexNow. The markers are static attributes, so prerendered and client HTML should match, but check a Vercel preview's console for `[GA4] preview (sending disabled)` `section_view` lines before promoting. Also open: whether Google records extra `page_view`s while infinite listings rewrite `?page=N` with `replaceState`. This predates section views and does not duplicate them, but confirm it in DebugView after deployment.

Also not covered locally: service pages (this checkout has no generated service content), the case-study deal-card view, state overview pages, and the unauthorized and route-error pages. Their markers are in place but were not loaded in a browser.

**Careers path fix.** `/careers` was missing from the analytics path allowlist, so every page view and event on the careers page was recorded as `page_path=/other`, `page_type=other`. It now records `/careers`. Expect careers traffic to move from `/other` to `/careers` in reports from deployment onwards.
