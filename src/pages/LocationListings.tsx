import { useLoaderData, Navigate, Link } from 'react-router-dom';
import PageHead from '@/components/PageHead';
import Breadcrumbs, { type BreadcrumbItem } from '@/components/Breadcrumbs';
import FAQAccordion from '@/components/FAQAccordion';
import EditorialLocationContent from '@/components/EditorialLocationContent';
import { editorialFaqLd, serializeEditorialLd } from '@/lib/editorialSeo';
import { SITE_URL, ORG_ID, WEBSITE_ID } from '@/config/config';
import { CITY_HUBS } from '@/data/cityHubs';
import { STATE_HUBS } from '@/data/stateHubs';
import { warehousePath } from '@/lib/warehouseSlug';
import type { LocationListingSeed } from '@/loaders/locationLoader';
import { readLocationListingSeed } from '@/lib/locationListingSeed';
import { ListingsView } from './Listings';
import { catalogueSeo } from '@/lib/catalogueSeo';
import { getListingHubCopy, fillListingCount, listingHubFaqs } from '@/data/listingHubs';
import { listingCanonicalPath } from '@/lib/listingRoutes.mjs';
import { NearbyMicromarketsBlock } from '@/components/ListingPageBreak';

export default function LocationListings() {
  const loaded = useLoaderData() as LocationListingSeed | null;
  if (!loaded) return <Navigate to="/listings" replace />;
  const data = readLocationListingSeed(loaded);
  const { type, canonical, slug, warehouseType, typeCounts, parentCity } = data;
  const total = data.pagination.totalItems;
  const isMicromarket = type === 'micromarket';
  // Micromarkets nest under their parent city: /listings/city/{city}/{locality}.
  const basePath =
    isMicromarket && parentCity
      ? `/listings/city/${parentCity.slug}/${slug}`
      : `/listings/${type}/${slug}`;
  const path = warehouseType ? `${basePath}/${warehouseType.toLowerCase()}` : basePath;
  // PEB/RCC pages and their back pages name the place page as canonical,
  // except the few held pages that outrank their parent (listingRoutes.mjs).
  const canonicalPath = listingCanonicalPath(path);
  const typeLabel = warehouseType === 'PEB' ? 'PEB' : warehouseType === 'RCC' ? 'RCC' : '';
  const headingPrefix = warehouseType ? `${typeLabel} Warehouses` : 'Warehouses';
  // A bare locality name is ambiguous on its own ("Ernakulam" is also a city
  // name elsewhere in the data), so micromarket titles carry the parent city.
  const titlePlace =
    isMicromarket && parentCity && parentCity.canonical !== canonical
      ? `${canonical}, ${parentCity.canonical}`
      : canonical;
  // Published CMS fields own base hub metadata. Construction-type variants
  // keep their specific copy rather than inheriting the broader city's text.
  const hub = warehouseType ? undefined : getListingHubCopy(basePath);
  const cmsContent = hub ?? (warehouseType ? undefined : (data.cmsMetadata ?? data.overview?.content));
  const generatedHeading = `${headingPrefix} for Rent in ${titlePlace}`;
  const heading = cmsContent?.h1?.trim() || generatedHeading;
  // "Godowns" on base pages only — Search Console shows "godown for rent in {city}"
  // queries; type pages keep tighter titles (those queries say "PEB"/"RCC warehouse").
  const seoTitle = cmsContent?.seoTitle?.trim() || (warehouseType
    ? `${headingPrefix} for Rent in ${titlePlace} | WareOnGo`
    : `Warehouses & Godowns for Rent in ${titlePlace} | WareOnGo`);
  const descSubject = warehouseType ? `${typeLabel} warehouses` : 'Warehouses';

  // Build-time stats baked into the fallback description + overview summary — concrete,
  // extractable numbers (count, size range) anchored to the location name.
  // Rates are deliberately excluded: missing ratePerSqft defaults to 35 in
  // transformWarehouseData, so a computed range would be unreliable.
  //
  // Thin-market threshold: below this count, the copy drops the count and
  // size range — "1 verified warehouse in Pune" advertises weakness, not
  // inventory. The grid itself still shows whatever exists.
  const STATS_MIN_LISTINGS = 5;
  const showStats = total >= STATS_MIN_LISTINGS;
  const fmtSqft = (n: number) => n.toLocaleString('en-IN');
  const minSize = data.summary.minSize;
  const maxSize = data.summary.maxSize;
  const sizeRange =
    minSize !== null && maxSize !== null
      ? minSize === maxSize
        ? `${fmtSqft(minSize)} sqft`
        : `${fmtSqft(minSize)} to ${fmtSqft(maxSize)} sqft`
      : null;
  // ", ranging from 5,000 to 120,000 sqft" / " of 24,000 sqft" (single listing)
  const sizeLead = sizeRange ? (minSize === maxSize ? ` of ${sizeRange}` : `, ranging from ${sizeRange}`) : '';
  const countNoun = `${total} verified ${warehouseType ? `${typeLabel} ` : ''}warehouse${total === 1 ? '' : 's'}`;

  // "godown" synonym on base pages only — exact-match for "godown for rent in {city}"
  // queries (Search Console shows them); Google bolds the matching phrase in the snippet.
  const godownClause = warehouseType ? '' : ` Also listed as godowns for rent in ${canonical}.`;
  const descriptionTemplate = cmsContent?.metaDescription?.trim();
  const fallbackDescription = showStats
    ? `${countNoun} for rent in ${titlePlace}${sizeRange ? `, ${sizeRange}` : ''}. Transparent pricing, curated shortlist in 4 hours.${godownClause}`
    : `${descSubject} for rent in ${titlePlace}. Verified listings with transparent pricing. Get custom options, expert guidance & site visit within 48 hours.${godownClause}`;
  const descriptionFor = (count: number) => descriptionTemplate
    ? fillListingCount(descriptionTemplate, count) : fallbackDescription;

  // Machine-readable synonyms + micro-markets. "Godown" matches North-Indian query
  // phrasing; hub localities (curated in cityHubs.ts / stateHubs.ts) associate
  // locality-level queries ("warehouse in okhla") with the parent location page.
  // State pages additionally carry the cities that actually have inventory there,
  // derived live from the loader data (so they stay current as listings change).
  // Micromarket pages are themselves a locality, so they get no hub list — the
  // parent-city keyword below is the association that matters for them.
  const hubs =
    warehouseType || isMicromarket
      ? []
      : ((type === 'city' ? CITY_HUBS[slug] : STATE_HUBS[slug]) ?? []);
  const stateCities = type === 'state' && !warehouseType ? data.summary.cities : [];
  const keywordPlaces = [...new Set([...stateCities, ...hubs])];
  const ldKeywords = warehouseType
    ? undefined
    : [
        `warehouse for rent in ${canonical}`,
        `godown for rent in ${canonical}`,
        // "warehouse in nelamangala bangalore" — the qualified phrasing people
        // actually search for a locality.
        ...(isMicromarket && parentCity && parentCity.canonical !== canonical
          ? [
              `warehouse for rent in ${canonical} ${parentCity.canonical}`,
              `godown for rent in ${canonical} ${parentCity.canonical}`,
            ]
          : []),
        ...keywordPlaces.map((p) => `warehouse for rent in ${p}`),
      ].join(', ');

  const collectionLd = ({ warehouses, pagination, search }: Pick<LocationListingSeed, 'warehouses' | 'pagination'> & { search: string }) => ({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: heading,
    ...(warehouseType ? {} : { alternateName: hub?.alternateNames.length ? hub.alternateNames : [`Godowns for Rent in ${canonical}`] }),
    ...(ldKeywords ? { keywords: ldKeywords } : {}),
    description: descriptionFor(pagination.totalItems),
    url: `${SITE_URL}${catalogueSeo(path, search).path}`,
    isPartOf: { '@id': WEBSITE_ID },
    provider: { '@id': ORG_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: pagination.totalItems,
      itemListElement: warehouses.slice(0, 50).map((w, idx) => ({
        '@type': 'ListItem',
        position: (pagination.currentPage - 1) * pagination.pageSize + idx + 1,
        url: `${SITE_URL}${warehousePath({ id: w.id, size: w.size, warehouseType: w.warehouseType, city: w.location.city })}`,
        name: `Warehouse ${w.id}, ${w.location.city}, ${w.location.state}`,
      })),
    },
  });

  const faqs = listingHubFaqs(data.overview?.content.faqs ?? data.overviewFaqs, hub);
  const overview = data.overview && { ...data.overview, content: { ...data.overview.content, faqs } };

  // Page two onwards renders only the heading, breadcrumb, filters, listings
  // and page links: the editorial copy, FAQ and its schema live on page one.
  return <ListingsView key={path} initialData={data} preset={data.filters}
    listId={`location:${type}:${slug}:${warehouseType || 'all'}`}
    afterResults={data.nearby ? <NearbyMicromarketsBlock nearby={data.nearby} /> : undefined}
    content={({ firstPage }) => firstPage && <div className="mt-12 sm:mt-20 border-t border-ui-line pt-8 sm:pt-12">
      <p id="listing-summary" className="max-w-3xl text-sm leading-normal text-wareongo-slate">
        {showStats ? (
          <>
            {countNoun} available for rent in {canonical}
            {sizeLead}
            {!warehouseType && typeCounts && typeCounts.PEB > 0 && typeCounts.RCC > 0
              ? ` including ${typeCounts.PEB} PEB and ${typeCounts.RCC} RCC options`
              : ''}
            . Transparent pricing and expert guidance.
          </>
        ) : (
          <>
            Verified {warehouseType ? `${typeLabel} ` : ''}warehouses for rent in {canonical}.
            Transparent pricing and expert guidance.
          </>
        )}
      </p>
      {overview ? (
        <section id="listing-overview" aria-labelledby="listing-overview-title" className="mt-8 sm:mt-10 scroll-mt-24">
          <EditorialLocationContent data={overview} embedded />
        </section>
      ) : faqs.length ? (
        <section aria-labelledby="listing-faq-title" data-analytics-section="faq" className="mt-8 sm:mt-10">
          <div className="max-w-4xl mx-auto">
            <p className="ui-eyebrow text-wareongo-slate mb-3">About warehousing in {titlePlace}</p>
            <h2 id="listing-faq-title" className="ui-section-title text-wareongo-blue mb-6">Frequently Asked Questions</h2>
            <FAQAccordion items={faqs} defaultOpenIndex={null} />
            {data.overviewPath && <Link to={data.overviewPath} className="inline-flex min-h-11 items-center mt-4 text-sm text-wareongo-blue hover:underline">Read the {canonical} overview →</Link>}
          </div>
        </section>
      ) : null}
    </div>}
    head={results => <PageHead title={seoTitle} description={descriptionFor(results.pagination.totalItems)} path={path} canonical={canonicalPath}>
      <script type="application/ld+json">{serializeEditorialLd(collectionLd(results))}</script>
      {results.firstPage && faqs && faqs.length > 0 && <script type="application/ld+json">{serializeEditorialLd(editorialFaqLd(faqs))}</script>}
    </PageHead>}
    header={({ firstPage }) => <>
          <Breadcrumbs
            className="mb-3 md:mb-6"
            items={
              warehouseType
                ? ([
                    { label: 'Home', path: '/' },
                    { label: 'Listings', path: '/listings' },
                    ...(data.breadcrumbAncestors ?? []),
                    { label: canonical, path: basePath },
                    { label: `${typeLabel} warehouses` },
                  ] satisfies BreadcrumbItem[])
                : ([
                    { label: 'Home', path: '/' },
                    { label: 'Listings', path: '/listings' },
                    ...(data.breadcrumbAncestors ?? []),
                    { label: canonical },
                  ] satisfies BreadcrumbItem[])
            }
          />

          <header className="mb-5 md:mb-10 max-w-5xl" data-analytics-section="hero">
            <h1
              id="location-title"
              className="ui-page-title max-md:text-[clamp(24px,7vw,28px)] text-wareongo-blue"
            >
              {heading === generatedHeading ? <>
                {headingPrefix} for Rent{' '}
                <span className="md:block">in {titlePlace}</span>
              </> : heading}
            </h1>
            {firstPage && hub?.contentLine && <p className="mt-4 text-base leading-relaxed text-wareongo-slate" data-listing-content-line>{hub.contentLine}</p>}

            {/* Micromarkets have no PEB/RCC variants — they link up to their city instead. */}
            {isMicromarket && parentCity && parentCity.canonical !== canonical && (
              <div className="mt-3 md:mt-5 flex flex-wrap gap-2">
                <Link
                  to={`/listings/city/${parentCity.slug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-ui-outline text-sm text-wareongo-blue hover:bg-ui-tint transition-colors"
                >
                  All warehouses in {parentCity.canonical}
                </Link>
              </div>
            )}

            {/* Type filter chips on base location pages — internal linking to PEB / RCC variants */}
            {!warehouseType && !isMicromarket && typeCounts && (typeCounts.PEB > 0 || typeCounts.RCC > 0) && (
              <div role="group" aria-label="Warehouse types"
                className="-mx-1.5 mt-3 flex flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain scroll-px-1.5 px-1.5 py-1.5 [scrollbar-width:thin] md:mt-5">
                {typeCounts.PEB > 0 && (
                  <Link
                    to={`${basePath}/peb`}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-full border border-ui-outline text-sm text-wareongo-blue hover:bg-ui-tint transition-colors"
                  >
                    PEB warehouses
                    <span className="text-wareongo-slate">({typeCounts.PEB})</span>
                  </Link>
                )}
                {typeCounts.RCC > 0 && (
                  <Link
                    to={`${basePath}/rcc`}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-full border border-ui-outline text-sm text-wareongo-blue hover:bg-ui-tint transition-colors"
                  >
                    RCC warehouses
                    <span className="text-wareongo-slate">({typeCounts.RCC})</span>
                  </Link>
                )}
              </div>
            )}
          </header>
    </>} />;
}
