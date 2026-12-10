import { WarehouseMapSkeleton } from '@/components/PageSkeletons';
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useLoaderData } from 'react-router-dom';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { ClientOnly } from 'vite-react-ssg';
import { Link } from 'react-router-dom';
import PageHead from '@/components/PageHead';
import Breadcrumbs from '@/components/Breadcrumbs';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import WarehouseImageCarousel from '@/components/WarehouseImageCarousel';
import WarehouseInfo, { specPresent } from '@/components/WarehouseInfo';
import ListingTimestamps from '@/components/ListingTimestamps';
import WarehouseCard from '@/components/WarehouseCard';
import ContactFormDialog from '@/components/ContactFormDialog';
import FAQAccordion, { type FAQEntry } from '@/components/FAQAccordion';
import { SITE_URL, ORG_ID, WEBSITE_ID } from '@/config/config';
import { trackEvent } from '@/lib/analytics';
import { useListingResults } from '@/hooks/useListingAnalytics';
import { warehousePath } from '@/lib/warehouseSlug';
import { resolveWarehouseCopy, warehouseAboutParagraphs } from '@/lib/warehouseCopy';
import { warehouseHubLinks } from '@/lib/listingBreadcrumbs';
import type { WarehouseLoaderData } from '@/loaders/warehouseLoader';

// Leaflet touches `window` at module import time — lazy-load behind ClientOnly so SSG never resolves it.
const WarehouseLocationMap = lazy(() => import('@/components/WarehouseLocationMap'));

const buildJsonLd = (data: NonNullable<WarehouseLoaderData>) => {
  const loc = data.specifications.location;
  const space = data.specifications.space;
  const path = warehousePath({
    id: data.id,
    size: space.totalSpace,
    warehouseType: data.specifications.infrastructure.type,
    city: loc.city,
  });
  // Use the backend's update timestamp for the structured freshness signal.
  const updatedAt = data.rawData?.updatedAt;
  // RealEstateListing is in schema.org's pending namespace; pairing with Place keeps
  // compatibility with crawlers that haven't adopted the pending vocab yet.
  return {
    '@context': 'https://schema.org',
    '@type': ['RealEstateListing', 'Place'],
    '@id': `${SITE_URL}${path}`,
    name: `Warehouse ${data.id}, ${loc.city}, ${loc.state}`,
    url: `${SITE_URL}${path}`,
    ...(updatedAt ? { dateModified: String(updatedAt).slice(0, 10) } : {}),
    isPartOf: { '@id': WEBSITE_ID },
    provider: { '@id': ORG_ID },
    image: data.images && data.images.length > 0 ? data.images : undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: loc.address,
      addressLocality: loc.city,
      addressRegion: loc.state,
      postalCode: loc.postalCode ?? undefined,
      addressCountry: 'IN',
    },
    additionalProperty: [
      space.totalSpace
        ? { '@type': 'PropertyValue', name: 'Total area (sqft)', value: space.totalSpace }
        : null,
      space.ratePerSqft
        ? { '@type': 'PropertyValue', name: 'Rate (INR per sqft)', value: space.ratePerSqft }
        : null,
      data.specifications.infrastructure.type
        ? { '@type': 'PropertyValue', name: 'Warehouse type', value: data.specifications.infrastructure.type }
        : null,
      data.specifications.infrastructure.clearHeight
        ? { '@type': 'PropertyValue', name: 'Clear height', value: data.specifications.infrastructure.clearHeight }
        : null,
    ].filter(Boolean),
  };
};

const WarehouseDetail = () => {
  const warehouseData = useLoaderData() as WarehouseLoaderData;
  const navigate = useNavigate();
  const [isContactDialogOpen, setIsContactDialogOpen] = useState(false);

  useListingResults({ list_id: 'related_warehouses', origin_warehouse_id: warehouseData?.id,
    placement: 'related_warehouses', page: 1, page_size: warehouseData?.related?.length,
    result_count: warehouseData?.related?.length || 0, total_count: warehouseData?.related?.length || 0,
    result_status: warehouseData?.related?.length ? 'success' : 'empty' }, !!warehouseData);

  useEffect(() => {
    if (!warehouseData) { trackEvent('content_load_error', { error_code: 'warehouse_not_found' }); return; }
    trackEvent('view_listing', {
      warehouse_id: warehouseData.id,
      city: warehouseData.specifications?.location?.city,
      state: warehouseData.specifications?.location?.state,
      size_sqft: warehouseData.specifications?.space?.totalSpace,
      price_per_sqft: warehouseData.specifications?.space?.ratePerSqft,
    });
  }, [warehouseData]);

  const handleBackClick = () => {
    trackEvent('nav_click', { placement: 'warehouse_detail_back', destination: '/listings', label: 'Back to listings' });
    navigate('/listings');
  };

  const handleRequestCallback = () => {
    if (!warehouseData) return;
    trackEvent('cta_click', {
      label: 'Request a callback',
      placement: 'warehouse_detail',
      cta_id: 'request_callback', form_id: 'warehouse_detail_callback', lead_type: 'warehouse_enquiry',
      warehouse_id: warehouseData.id,
    });
    setIsContactDialogOpen(true);
  };

  // Loader returned null — warehouse not found / invalid id.
  if (!warehouseData) {
    return (
      <div className="min-h-screen flex flex-col bg-wareongo-ivory">
        <PageHead
          title="Warehouse Not Found | WareOnGo"
          description="This warehouse listing is no longer available."
          path="/warehouse/not-found"
          noindex
        />
        <Navbar />
        <main className="flex-grow bg-wareongo-ivory">
          <div className="section-container page-content">
            <div className="flex items-center justify-center min-h-[60vh]">
              <div className="text-center max-w-md border border-ui-outline rounded-xl p-8">
                <AlertCircle className="w-12 h-12 text-wareongo-blue mx-auto mb-4" />
                <h2 className="ui-section-title text-wareongo-blue mb-2">
                  Warehouse Not Found
                </h2>
                <p className="text-wareongo-slate text-sm mb-6">
                  The warehouse you are looking for does not exist or has been removed.
                </p>
                <button
                  onClick={handleBackClick}
                  className="ui-button ui-button--secondary"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to listings
                </button>
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const loc = warehouseData.specifications.location;
  const space = warehouseData.specifications.space;
  const infra = warehouseData.specifications.infrastructure;
  const copy = resolveWarehouseCopy(warehouseData.rawData?.ldp_copy);
  const selfPath = warehousePath({
    id: warehouseData.id,
    size: space.totalSpace,
    warehouseType: infra.type,
    city: loc.city,
  });
  const hubLinks = warehouseHubLinks(warehouseData.breadcrumbAncestors);

  const sizeLabel = space.totalSpace ? `${space.totalSpace.toLocaleString()} sqft` : '';
  const typeLabel = infra.type && infra.type !== 'Standard' ? infra.type : '';
  // Derive a locality from the comma-separated address: locate the city in
  // the segments and take the nearest preceding segment that isn't a pincode,
  // state, or country. If the city isn't found, bail rather than guess —
  // single-blob addresses would otherwise dump the whole string into the title.
  const localityFromAddress = (() => {
    if (!loc.address) return '';
    const cityLc = (loc.city ?? '').trim().toLowerCase();
    const stateLc = (loc.state ?? '').trim().toLowerCase();
    const COUNTRIES = new Set(['india', 'bharat']);
    const MAX_LEN = 40;
    // Strip trailing pincode patterns like " - 201301" or ", 560100" so segments
    // like "Uttar Pradesh - 201301" normalize to "Uttar Pradesh".
    const stripTrailingPin = (s: string) => s.replace(/[\s,-]*\d{5,6}\s*$/, '').trim();

    const segments = loc.address
      .split(',')
      .map((s) => stripTrailingPin(s.trim()))
      .filter(Boolean);

    const cityIdx = segments.findIndex((s) => s.toLowerCase() === cityLc);
    if (cityIdx < 0) return '';

    const candidates = segments.slice(0, cityIdx).filter((s) => {
      const lc = s.toLowerCase();
      if (lc === cityLc || lc === stateLc) return false;
      if (COUNTRIES.has(lc)) return false;
      if (/^\d{5,6}$/.test(s)) return false;
      if (s.length > MAX_LEN) return false;
      return true;
    });

    return candidates.length > 0 ? candidates[candidates.length - 1] : '';
  })();
  const localePart = localityFromAddress
    ? `${localityFromAddress}, ${loc.city}`
    : loc.city;

  const titleParts = [sizeLabel, typeLabel, 'Warehouse for Rent in', `${localePart}, ${loc.state}`]
    .filter(Boolean)
    .join(' ');
  const seoTitle = `${titleParts} | WareOnGo`;

  const features: string[] = [];
  if (typeLabel) features.push(`${typeLabel} construction`);
  if (infra.clearHeight && infra.clearHeight !== 'Not specified') {
    features.push(`${infra.clearHeight} clear height`);
  }
  const featureSentence = features.length > 0 ? `${features.join(', ')}. ` : '';

  const descLead = [sizeLabel, typeLabel, 'warehouse available for rent in', `${localePart}, ${loc.state}.`]
    .filter(Boolean)
    .join(' ');
  const seoDescription = copy?.meta ?? `${descLead} ${featureSentence}Get custom options, expert guidance & site visit within 48 hours.`;
  const ogImage = warehouseData.images && warehouseData.images.length > 0 ? warehouseData.images[0] : undefined;
  const jsonLd = buildJsonLd(warehouseData);

  // Per-listing FAQs — each entry renders only when the underlying field is
  // genuinely present (the API layer substitutes sentinel strings/defaults for
  // missing data, filtered here; never publish a fabricated answer). The
  // FAQPage JSON-LD is generated from this same array, so the schema text
  // always matches the rendered answers. Rent is deliberately excluded until
  // the backend exposes raw nullable rates.
  const clearHeight =
    infra.clearHeight && infra.clearHeight !== 'Not specified' ? infra.clearHeight : null;
  const compliancesText =
    warehouseData.specifications.compliance.compliances &&
    warehouseData.specifications.compliance.compliances !== 'Compliance information not available'
      ? warehouseData.specifications.compliance.compliances
      : null;
  const fireNocAvailable = warehouseData.specifications.compliance.fireNocAvailable === true;

  const faqs: FAQEntry[] = [];
  if (space.totalSpace) {
    faqs.push({
      q: 'How big is this warehouse?',
      a: `This${typeLabel ? ` ${typeLabel}` : ''} warehouse offers ${space.totalSpace.toLocaleString()} sqft of space in ${localePart}, ${loc.state}. Like every listing on WareOnGo, it has been physically inspected by our Area Managers, who validate the specifications and compliance documents before it goes live.`,
    });
  }
  if (typeLabel === 'PEB') {
    faqs.push({
      q: 'What type of construction is this warehouse?',
      a: 'This is a PEB (pre-engineered building) warehouse: a factory-fabricated steel structure bolted together on a concrete plinth. PEB sheds offer wide column-free spans and higher eaves than concrete construction, typically supporting 4–6 racking levels, and are the construction style behind most modern Grade A logistics space in India.',
      link: { to: '/blogs/peb-vs-rcc-warehouse', label: 'PEB vs RCC: which should you lease? →' },
    });
  } else if (typeLabel === 'RCC') {
    faqs.push({
      q: 'What type of construction is this warehouse?',
      a: 'This is an RCC (reinforced cement concrete) warehouse with cast-in-place concrete construction. RCC buildings carry high inherent fire resistance and stay cooler inside thanks to thermal mass, and they are the standard choice for in-city godowns, multi-storey storage and heavy point loads such as machinery.',
      link: { to: '/blogs/peb-vs-rcc-warehouse', label: 'PEB vs RCC: which should you lease? →' },
    });
  }
  if (clearHeight) {
    faqs.push({
      q: 'What is the clear height of this warehouse?',
      a: `The clear height is ${clearHeight}, measured to the lowest obstruction such as sprinkler lines or ducting. As a rule of thumb, each pallet-racking level needs roughly 1.8–2 m, so clear height decides how far you can stack vertically, and with it, your effective cost per pallet position.`,
    });
  }
  if (fireNocAvailable) {
    faqs.push({
      q: 'Is this warehouse fire compliant?',
      a: 'Yes, a fire NOC is available for this warehouse, verified during physical inspection. A current fire NOC from the state fire department is mandatory for warehouses above state-specific size thresholds, and insurers generally require it before covering stock, so this materially de-risks the lease.',
    });
  }
  if (compliancesText) {
    faqs.push({
      q: 'What compliances does this warehouse have?',
      a: `Compliances on record: ${compliancesText}. These are validated by WareOnGo's Area Managers during physical verification. Note that tenants typically need their own registrations on top: GST additional place of business, trade licence, and sector-specific licences such as FSSAI for food storage.`,
      link: { to: '/blogs/warehouse-compliance-checklist-india', label: 'Full compliance checklist →' },
    });
  }

  // Spec-sheet FAQs — sourced from /warehouses/:id/specifications; each renders
  // only when the underlying field carries a real value (specPresent filters
  // nulls and "N/A" markers).
  const specs = warehouseData.specs;
  const spec = (key: string): string | null =>
    specs && specPresent(specs[key]) ? String(specs[key]).trim() : null;

  const numberOfDocks =
    infra.numberOfDocks && infra.numberOfDocks !== 'Not specified' ? infra.numberOfDocks : null;
  if (numberOfDocks) {
    const apron = spec('dockApronLengthFt');
    faqs.push({
      q: 'How many loading docks does this warehouse have?',
      a: `This warehouse has ${numberOfDocks} dock${/^1$/.test(numberOfDocks.trim()) ? '' : 's'}${apron ? `, with a ${apron} ft dock apron` : ''}. Dock count drives loading throughput. As a benchmark, modern Grade A facilities provision roughly one dock per 10,000 sqft.`,
    });
  }
  const powerKva = spec('powerKva');
  if (powerKva) {
    faqs.push({
      q: 'What is the power supply at this warehouse?',
      a: `The warehouse has ${powerKva}${/kva/i.test(powerKva) ? '' : ' kVA'} of power on record. Sanctioned power determines how much material-handling equipment, lighting and machinery the facility can run simultaneously.`,
    });
  }
  const flooringType = spec('flooringType');
  if (flooringType) {
    const floorStrength = spec('floorStrengthPerSqm');
    faqs.push({
      q: 'What flooring does this warehouse have?',
      a: `The warehouse has ${flooringType} flooring${floorStrength ? ` rated at ${floorStrength} per sqm` : ''}. Flooring quality and load rating govern the racking heights and forklift operations a facility can support.`,
    });
  }
  const highwayDistance = spec('distance_from_highway');
  const approachRoad = spec('approachRoadWidth');
  if (highwayDistance || approachRoad) {
    const parts = [
      highwayDistance ? `the warehouse is ${highwayDistance} from the highway` : '',
      approachRoad ? `the approach road is ${approachRoad} wide` : '',
    ].filter(Boolean);
    const sentence = parts.join(' and ');
    faqs.push({
      q: 'How is the road access to this warehouse?',
      a: `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}. Highway proximity and approach-road width decide which container sizes can reach the gate and how fast trucks turn around.`,
    });
  }
  faqs.push({
    q: 'How do I visit or book this warehouse?',
    a: 'Send an enquiry through WareOnGo and our team will arrange a site visit within 48 hours. For custom requirements, a curated shortlist is typically delivered within 4 hours. Every property is physically inspected before listing, and we handle negotiations, compliance and paperwork end-to-end. You only pay when you close.',
  });

  const displayedFaqs = copy?.faqs ?? faqs;
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: displayedFaqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };

  return (
    <div className="min-h-screen flex flex-col bg-wareongo-ivory">
      <PageHead
        title={seoTitle}
        description={seoDescription}
        path={selfPath}
        image={ogImage}
        noindex={warehouseData.rawData?.indexed === false}
      >
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
        <script type="application/ld+json">{JSON.stringify(faqLd)}</script>
      </PageHead>
      <Navbar />

      <main
        className="flex-grow bg-wareongo-ivory bg-opacity-50"
        role="main"
        aria-labelledby="warehouse-title"
      >
        <div className="section-container page-content">
          {/* Breadcrumbs */}
          <Breadcrumbs
            className="mb-4 sm:mb-6"
            items={[
              { label: 'Home', path: '/' },
              { label: 'Listings', path: '/listings' },
              ...(warehouseData.breadcrumbAncestors ?? []),
              { label: `Warehouse #${warehouseData.id}`, path: selfPath },
            ]}
          />

          {/* Main Content - Responsive Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 mb-6 lg:mb-8">
            {/* Image Carousel - Mobile: order-1, Desktop: spans 2 rows */}
            <div className="space-y-4 order-1 lg:row-span-2" data-analytics-section="gallery">
              <WarehouseImageCarousel
                images={warehouseData.images}
                imageFallbacks={warehouseData.imageFallbacks}
                warehouseId={warehouseData.id}
                city={loc.city}
                state={loc.state}
                sizeSqft={space.totalSpace}
              />
            </div>

            {/* Warehouse Information - Mobile: order-2, Desktop: top right */}
            <div className="space-y-4 sm:space-y-6 order-2 lg:order-2">
              {/* Header */}
              <header data-analytics-section="hero">
                <div className="flex justify-end mb-2">
                  <span
                    className="bg-wareongo-ivory border border-ui-line text-wareongo-blue px-2.5 py-1 rounded-md text-xs font-semibold"
                    aria-label={`Warehouse ID ${warehouseData.id}`}
                  >
                    ID: {warehouseData.id}
                  </span>
                </div>
                <h1
                  id="warehouse-title"
                  className="ui-page-title text-wareongo-blue mb-3"
                >
                  {loc.city}, {loc.state}
                </h1>
                <address className="not-italic">
                  <p className="text-sm sm:text-base text-wareongo-slate leading-relaxed">
                    {loc.address}
                  </p>
                </address>
                <ListingTimestamps
                  updatedAt={warehouseData.rawData.updatedAt}
                  createdAt={warehouseData.rawData.createdAt}
                />
              </header>

              {/* Quick Stats */}
              <section aria-labelledby="quick-stats-title" data-analytics-section="quick_stats">
                <h2 id="quick-stats-title" className="sr-only">Quick Statistics</h2>
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <div className="border border-ui-outline rounded-xl p-4 sm:p-5">
                    <div className="ui-eyebrow text-wareongo-slate mb-1.5">
                      Total area
                    </div>
                    <div className="ui-metric text-wareongo-blue">
                      {space.totalSpace.toLocaleString()}
                      <span className="text-sm font-medium text-wareongo-slate ml-1">sqft</span>
                    </div>
                  </div>
                  <div className="border border-ui-outline rounded-xl p-4 sm:p-5">
                    <div className="ui-eyebrow text-wareongo-slate mb-1.5">
                      Rate
                    </div>
                    {space.ratePerSqft ? (
                      <div className="ui-metric text-wareongo-blue">
                        ₹{space.ratePerSqft}
                        <span className="text-sm font-medium text-wareongo-slate ml-1">/ sqft</span>
                      </div>
                    ) : (
                      // Unguarded, this read "₹0 / sqft". The JSON-LD and the
                      // prose below already skip a missing rate.
                      <div className="ui-metric text-wareongo-slate">On request</div>
                    )}
                  </div>
                </div>
              </section>

              {/* Contact Button */}
              <section aria-labelledby="contact-actions-title" data-analytics-section="contact_actions">
                <h2 id="contact-actions-title" className="sr-only">Contact Actions</h2>
                <button
                  onClick={handleRequestCallback}
                  className="ui-button w-full focus:outline-none focus:ring-2 focus:ring-wareongo-blue/40 focus:ring-offset-2"
                  aria-describedby="request-callback-desc"
                >
                  Request a callback
                </button>
                <span id="request-callback-desc" className="sr-only">
                  Opens a form to request a callback from our team about this warehouse
                </span>
                {/* Plain anchors in the static HTML: the page's links into its micromarket and city hubs. */}
                {hubLinks.length > 0 && (
                  <p className="mt-3 flex flex-col items-start text-sm [&_a]:py-1 [&_a]:text-wareongo-blue [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-wareongo-slate">
                    {hubLinks.map(link => <Link key={link.path} to={link.path}>{link.label}</Link>)}
                  </p>
                )}
              </section>
            </div>

            {/* Location Map - Mobile: order-3 (below info), Desktop: bottom right */}
            <div className="order-3 lg:order-3 lg:self-end">
              <section aria-labelledby="location-map-title" data-analytics-section="location_map">
                <span className="ui-eyebrow text-wareongo-slate block mb-2">
                  Location
                </span>
                <h2 id="location-map-title" className="sr-only">Location</h2>
                <ClientOnly fallback={<WarehouseMapSkeleton />}>
                  {() => (
                    <Suspense fallback={<WarehouseMapSkeleton />}>
                      <WarehouseLocationMap
                        address={loc.address}
                        city={loc.city}
                        state={loc.state}
                        postalCode={loc.postalCode}
                        warehouseId={warehouseData.id}
                        className="w-full h-48 sm:h-56 lg:h-60"
                      />
                    </Suspense>
                  )}
                </ClientOnly>
              </section>
            </div>
          </div>

          {/* Detailed Information */}
          <section aria-labelledby="detailed-info-title" data-analytics-section="specifications">
            <h2 id="detailed-info-title" className="sr-only">Detailed Warehouse Information</h2>
            <WarehouseInfo specifications={warehouseData.specifications} specs={warehouseData.specs} />
          </section>

          {/* Reviewed copy stays in the existing reading column; retain the template fallback. */}
          <section aria-labelledby="about-this-warehouse-title" data-analytics-section="about_warehouse" className="mt-10 sm:mt-12 max-w-3xl">
            <h2
              id="about-this-warehouse-title"
              className="ui-section-title text-wareongo-blue mb-4"
            >
              About This Warehouse
            </h2>
            {copy ? (
              <>
                <div className="space-y-4">
                  {warehouseAboutParagraphs(copy.about).map((paragraph, index) => (
                    <p key={index} className="text-sm sm:text-base text-wareongo-slate leading-relaxed">{paragraph}</p>
                  ))}
                </div>
                <h3 className="ui-card-title text-wareongo-blue mt-6 mb-3">Location &amp; access</h3>
                <p className="text-sm sm:text-base text-wareongo-slate leading-relaxed">{copy.location}</p>
                {copy.fit && (
                  <>
                    <h3 className="ui-card-title text-wareongo-blue mt-6 mb-3">Who this suits</h3>
                    <p className="text-sm sm:text-base text-wareongo-slate leading-relaxed">{copy.fit}</p>
                  </>
                )}
              </>
            ) : (
              <p className="text-sm sm:text-base text-wareongo-slate leading-relaxed">
                This{' '}
                {space.totalSpace ? <strong className="text-wareongo-charcoal">{space.totalSpace.toLocaleString()} sqft </strong> : null}
                {warehouseData.specifications.infrastructure.type !== 'Standard'
                  ? `${warehouseData.specifications.infrastructure.type} `
                  : ''}
                warehouse is located at {loc.address}, {loc.city}, {loc.state}
                {loc.postalCode ? ` (${loc.postalCode})` : ''}.
                {warehouseData.specifications.infrastructure.clearHeight !== 'Not specified'
                  ? ` It offers a clear height of ${warehouseData.specifications.infrastructure.clearHeight}, suitable for stacked storage and palletised operations.`
                  : ''}
                {space.ratePerSqft ? ` Available for rent at ₹${space.ratePerSqft} per sqft.` : ''}
                {warehouseData.specifications.compliance.compliances &&
                warehouseData.specifications.compliance.compliances !== 'Compliance information not available'
                  ? ` Compliances on record: ${warehouseData.specifications.compliance.compliances}.`
                  : ''}{' '}
                Spaces like this are also commonly listed as godowns for rent in {loc.city}.{' '}
                Browse more <Link to={`/listings/city/${loc.city.toLowerCase().replace(/\s+/g, '-')}`} className="text-wareongo-blue underline underline-offset-2">warehouses in {loc.city}</Link>{' '}
                or <Link data-analytics-placement="warehouse_detail_inline" to="/request-warehouse" className="text-wareongo-blue underline underline-offset-2">request a custom space</Link> if this doesn't fit your requirements.
              </p>
            )}
          </section>

          {/* Per-listing FAQs — accordion answers stay in the DOM when collapsed
              (see FAQAccordion), so the SSG HTML matches the FAQPage JSON-LD. */}
          <section aria-labelledby="warehouse-faq-title" data-analytics-section="faq" className="mt-10 sm:mt-12 max-w-3xl">
            <h2
              id="warehouse-faq-title"
              className="ui-section-title text-wareongo-blue mb-4"
            >
              Frequently Asked Questions
            </h2>
            <FAQAccordion items={displayedFaqs} />
          </section>

          {/* Related warehouses in the same city — internal linking for crawl + bounce reduction. */}
          {warehouseData.related && warehouseData.related.length > 0 && (
            <section aria-labelledby="related-warehouses-title" data-analytics-section="related_warehouses" className="mt-12 sm:mt-16">
              <h2
                id="related-warehouses-title"
                className="ui-section-title text-wareongo-blue mb-2"
              >
                More Warehouses in {loc.city}
              </h2>
              <p className="text-sm text-wareongo-slate mb-6">
                Other verified listings nearby.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {warehouseData.related.map((w, idx) => (
                  <WarehouseCard
                    key={w.id}
                    id={w.id}
                    index={idx}
                    analyticsContext={{ list_id: 'related_warehouses', placement: 'related_warehouses', origin_warehouse_id: warehouseData.id, list_position: idx + 1, page: 1, page_size: warehouseData.related.length }}
                    image={w.image}
                    images={w.images}
                    imageFallbacks={w.imageFallbacks}
                    address={w.address}
                    location={w.location}
                    size={w.size}
                    ceilingHeight={w.ceilingHeight}
                    price={w.price}
                    fireCompliance={w.fireCompliance}
                    numberOfDocks={w.numberOfDocks}
                    warehouseType={w.warehouseType}
                    micromarket={w.micromarket}
                    postalCode={w.postalCode}
                    updatedAt={w.updatedAt}
                    features={w.features}
                    href={warehousePath({ id: w.id, size: w.size, warehouseType: w.warehouseType, city: w.location.city })}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <Footer />

      {/* Contact Form Dialog */}
      <ContactFormDialog
        open={isContactDialogOpen}
        onOpenChange={setIsContactDialogOpen}
        title="Request Callback"
        description={`Request a callback from our team to discuss this warehouse opportunity. Warehouse ID: ${warehouseData.id} located at ${loc.address}, ${loc.city}, ${loc.state}.`}
        successMessage="Callback requested successfully! Our team will contact you soon."
        source={`warehouse-detail-${warehouseData.id}-callback`}
        requireCompanyName
        analyticsContext={{ warehouse_id: warehouseData.id, placement: 'warehouse_detail' }}
      />
    </div>
  );
};

export default WarehouseDetail;
