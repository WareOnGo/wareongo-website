import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import ContactFormDialog from '@/components/DeferredContactFormDialog';
import WarehousePhoto from '@/components/WarehousePhoto';
import { useWarehouseGallery } from '@/hooks/useWarehouseGallery';
import { useGallerySwipe } from '@/hooks/useGallerySwipe';
import WarehouseGalleryPreview from '@/components/WarehouseGalleryPreview';
import { trackEvent, type AnalyticsParams } from '@/lib/analytics';
import { useListingImpression } from '@/hooks/useListingAnalytics';
import { cardConstructionLabel, cardLocation, cardUpdateLabel } from '@/lib/warehouseCardData';
import { FILTER_MICROMARKETS } from '@/data/locations.generated';
import './WarehouseCard.css';

interface WarehouseCardProps {
  id: number;
  image?: string | null;
  images?: string[];
  /** Original-image fallback for each preferred WebP. */
  imageFallbacks?: (string | null)[];
  coverImage?: string;
  imageAlt?: string;
  imageSrcSet?: string;
  imageSizes?: string;
  /** Single photo validated by the CMS, including extensionless image URLs. */
  authoredImage?: { url: string; alt: string };
  address: string;
  location: { city: string; state: string };
  /** Ad pages show a locality and region without exposing a street address. */
  displayLocation?: { primary: string; city: string };
  micromarket?: string[] | null;
  postalCode?: string | null;
  warehouseType?: string | null;
  /** An explicit label for an additional construction type on an ad page. */
  warehouseTypeLabel?: string;
  updatedAt?: string | null;
  size: number;
  ceilingHeight: number | null;
  numberOfDocks?: number | null;
  price: number | null;
  fireCompliance: boolean | null;
  features?: string[];
  href: string;
  index?: number;
  /** Overview grids start below the hero; paging scrolls them into view. */
  priority?: boolean;
  analyticsContext?: AnalyticsParams;
  /** Landing pages can send every card action to their shared contact form. */
  onContact?: (trigger: HTMLButtonElement, context: AnalyticsParams) => void;
}

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function UpdatedBadge({ updatedAt, inline = false }: { updatedAt?: string | null; inline?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  // Evaluate freshness at visit time, including on cached prerendered pages.
  // Overlays, and the reserved inline row, keep geometry stable on hydration.
  useEffect(() => { setNow(Date.now()); }, [updatedAt]);
  const label = now === null ? null : cardUpdateLabel(updatedAt, now);
  const badge = label ? <time className="warehouse-card__updated" dateTime={updatedAt}>{label}</time> : null;
  return inline && updatedAt && Number.isFinite(Date.parse(updatedAt))
    ? <div className="warehouse-card__freshness">{badge}</div> : badge;
}

const WarehouseCard: React.FC<WarehouseCardProps> = ({
  id, image, images = [], imageFallbacks = [], coverImage, imageAlt, imageSrcSet, imageSizes, authoredImage, address, location, displayLocation,
  micromarket, postalCode, warehouseType, warehouseTypeLabel, updatedAt, size, ceilingHeight,
  numberOfDocks, price, fireCompliance, href, index = 0,
  priority = index === 0, analyticsContext = {}, onContact,
}) => {
  const listingContext = { ...analyticsContext, warehouse_id: id, warehouse_city: location.city, warehouse_state: location.state, size_sqft: size, price_per_sqft: price ?? undefined };
  const impressionRef = useListingImpression(listingContext);
  const place = displayLocation ?? cardLocation({ ...location, address, micromarket, postalCode, markets: FILTER_MICROMARKETS });
  // Keep address fallbacks shorter than a full locality name. CSS ellipsis
  // still handles narrower cards; the title and accessible name retain it all.
  const placeLabel = place && place.primary === address?.trim() && place.primary.length > 28
    ? `${place.primary.slice(0, 27).trimEnd()}…` : place?.primary;
  const placeDescription = [...new Set([place?.primary, displayLocation ? null : address, place?.city, location.state].filter(Boolean))].join(', ');
  const construction = warehouseTypeLabel ?? cardConstructionLabel(warehouseType);
  const altText = authoredImage?.alt || imageAlt || `${number.format(size)} sqft warehouse${place ? ` in ${[place.city, location.state].filter(Boolean).join(', ')}` : ''}`;
  const [interacting, setInteracting] = useState(false);
  const imageRef = useRef<HTMLDivElement>(null);
  const [isEnquiryOpen, setIsEnquiryOpen] = useState(false);
  const [enquiryIntent, setEnquiryIntent] = useState<'callback' | 'request-photos'>('callback');
  const enquiryTrigger = useRef<HTMLButtonElement>(null);
  const enquirySource = `warehouse-card-${id}-${enquiryIntent}`;
  const isPhotoRequest = enquiryIntent === 'request-photos';
  const gallery = useWarehouseGallery(id, images.length ? images : (image ? [image] : []), imageFallbacks, interacting, authoredImage?.url);
  const { index: currentImageIndex, previous: prevImageIndex, direction: slideDirection } = gallery.state;
  const frame = gallery.frames[currentImageIndex];
  const moveImage = (delta: 1 | -1, offset = 0) => {
    setInteracting(true);
    if (gallery.valid.length > 1 && !slideDirection) trackEvent('listing_gallery_interaction', { ...listingContext, placement: 'warehouse_card', action: delta === 1 ? 'next' : 'previous', image_index: ((gallery.position + delta + gallery.valid.length) % gallery.valid.length) + 1 });
    gallery.move(delta, offset);
  };
  const swipe = useGallerySwipe({
    viewport: imageRef, target: impressionRef, enabled: gallery.valid.length > 1, busy: !!slideDirection,
    resetKey: `${gallery.state.key}:${currentImageIndex}`, onSwipe: moveImage,
  });
  const hasHeight = Number.isFinite(ceilingHeight) && ceilingHeight > 0;
  const hasDocks = Number.isSafeInteger(numberOfDocks) && numberOfDocks >= 0;
  const hasRent = Number.isFinite(price) && price > 0;
  const hasSpecs = hasHeight || hasDocks || fireCompliance === true;
  const hasPhotos = gallery.valid.length > 0;
  const openEnquiry = (event: React.MouseEvent<HTMLButtonElement>, intent: 'callback' | 'request-photos') => {
    event.stopPropagation();
    const photos = intent === 'request-photos';
    const context: AnalyticsParams = {
      ...listingContext,
      cta_id: photos ? 'request_photos' : 'raise_enquiry',
      label: photos ? 'Request photos' : onContact ? 'Get details' : 'Raise Enquiry',
      source: `warehouse-card-${id}-${intent}`,
    };
    if (onContact) {
      onContact(event.currentTarget, context);
      return;
    }
    enquiryTrigger.current = event.currentTarget;
    setEnquiryIntent(intent);
    trackEvent('cta_click', { ...context, placement: 'warehouse_card', action: 'open_enquiry_modal',
      form_id: 'warehouse_card_enquiry', lead_type: 'warehouse_enquiry' });
    setIsEnquiryOpen(true);
  };

  // Carpet area is the primary listing fact; do not advertise an unknown size.
  if (!Number.isFinite(size) || size <= 0) return null;

  return (
    <>
      <div
        {...swipe.handlers}
        className="warehouse-card ui-listing-card"
        ref={impressionRef}
        data-warehouse-card={id}
        onPointerEnter={() => setInteracting(true)}
        onFocusCapture={() => setInteracting(true)}
        onTouchStart={() => setInteracting(true)}
      >
        <div ref={imageRef} style={{ ...gallery.transitionStyle, ...swipe.photoStyle }} className="warehouse-card__photo">
          {!hasPhotos ? (
            <div className="warehouse-card__empty">
              <img className="warehouse-card__brand" src="/logo_transparent.webp" alt="WareOnGo" width={120} height={85} draggable={false} />
              <p className="warehouse-card__photo-heading">Want a closer look?</p>
              <button type="button" className="warehouse-card__request-photos" aria-haspopup="dialog"
                onClick={event => openEnquiry(event, 'request-photos')}>
                Request photos <ArrowRight aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <WarehouseGalleryPreview gallery={gallery} delta={swipe.preview} />
              {slideDirection && prevImageIndex !== currentImageIndex && gallery.source(prevImageIndex) && (
                <img
                  src={gallery.source(prevImageIndex)} alt="" aria-hidden="true" draggable={false}
                  width={640} height={360}
                  className={`warehouse-gallery-photo warehouse-card__image ${slideDirection === 'left' ? 'animate-slide-out-left' : 'animate-slide-out-right'}`}
                  onError={event => { event.currentTarget.style.display = 'none'; }}
                />
              )}
              <WarehousePhoto
                key={`${gallery.state.key}:${currentImageIndex}`}
                primary={frame.primary} initialSrc={gallery.source(currentImageIndex)}
                preview={currentImageIndex === 0 && (!gallery.state.resolved[0] || gallery.state.resolved[0] === coverImage) ? coverImage : undefined}
                fallback={frame.fallback} alt={altText} width={640} height={360} draggable={false}
                srcSet={currentImageIndex === 0 ? imageSrcSet : undefined} sizes={imageSizes}
                className={`warehouse-gallery-photo warehouse-card__image ${slideDirection === 'left' ? 'animate-slide-in-left' : slideDirection === 'right' ? 'animate-slide-in-right' : ''}`}
                onLoaded={url => gallery.loaded(currentImageIndex, url)}
                onFailed={() => gallery.failed(currentImageIndex)}
                showLoadingIndicator={!authoredImage}
                loading={priority ? 'eager' : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : 'auto'}
              />
              {gallery.valid.length > 1 && (
                <>
                  <button type="button" className="warehouse-card__arrow warehouse-card__arrow--previous" onClick={() => moveImage(-1)} aria-label="Previous image">
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <button type="button" className="warehouse-card__arrow warehouse-card__arrow--next" onClick={() => moveImage(1)} aria-label="Next image">
                    <ChevronRight aria-hidden="true" />
                  </button>
                  <span className="sr-only" aria-live="polite" aria-atomic="true">Photo {gallery.position + 1} of {gallery.valid.length}</span>
                </>
              )}
            </>
          )}
          {construction && <span className="warehouse-card__type">{construction}</span>}
          {hasPhotos && <UpdatedBadge updatedAt={updatedAt} />}
        </div>

        <div className="warehouse-card__body">
          <dl className="warehouse-card__metrics">
            <div className="warehouse-card__metric warehouse-card__area">
              <dt>Carpet Area</dt>
              <dd><strong>{number.format(size)}</strong> <small>sqft</small></dd>
            </div>
            <div className="warehouse-card__metric warehouse-card__rent">
              <dt>Rent / Month</dt>
              <dd>{hasRent ? <><strong>₹{number.format(price)}</strong> <small>/sqft</small></> : <strong className="warehouse-card__rent-request">Rent on request</strong>}</dd>
            </div>
          </dl>
          <div className={place ? 'warehouse-card__place' : 'warehouse-card__place warehouse-card__place--unknown'}>
            {place && <MapPin aria-hidden="true" />}
            <div className="warehouse-card__place-text">
              <h2 title={place ? `${place.primary}${place.primary !== place.city ? ` · ${place.city}` : ''}` : undefined}>
                {onContact ? <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={`Enquire about warehouse ${id}: ${placeDescription}`}
                  onClick={event => onContact(event.currentTarget, { ...listingContext, label: `Warehouse ${id}`, source: enquirySource })}
                  className="warehouse-card__link"
                >
                  <span className={place ? undefined : 'sr-only'}>{placeLabel ?? `Enquire about warehouse ${id}`}</span>
                </button> : <Link
                  to={href}
                  aria-label={`View warehouse ${id}: ${placeDescription}`}
                  onClick={() => trackEvent('listing_open', listingContext)}
                  onAuxClick={event => { if (event.button === 1) trackEvent('listing_open', listingContext); }}
                  className="warehouse-card__link"
                >
                  <span className={place ? undefined : 'sr-only'}>{placeLabel ?? `View warehouse ${id}`}</span>
                </Link>}
              </h2>
              {place && place.primary !== place.city && <p>{place.city}</p>}
            </div>
          </div>
          {hasSpecs && (
            <ul className="warehouse-card__specs" aria-label="Warehouse specifications">
              {hasHeight && <li className="warehouse-card__spec" data-spec="height">{number.format(ceilingHeight)} ft Clear Height</li>}
              {hasDocks && <li className="warehouse-card__spec" data-spec="docks">{numberOfDocks === 0 ? 'Grade level only' : `${number.format(numberOfDocks)} ${numberOfDocks === 1 ? 'Dock' : 'Docks'}`}</li>}
              {fireCompliance === true && <li className="warehouse-card__spec" data-spec="fire">Fire NOC: Yes</li>}
            </ul>
          )}
          {!hasPhotos && <UpdatedBadge updatedAt={updatedAt} inline />}
          <div className="warehouse-card__actions">
            <button
              type="button" aria-haspopup="dialog"
              onClick={event => openEnquiry(event, 'callback')}
              className="warehouse-card__enquiry"
            >{onContact ? 'Get details' : 'Raise enquiry'}</button>
          </div>
        </div>
      </div>
      {!onContact && <ContactFormDialog
        open={isEnquiryOpen} onOpenChange={setIsEnquiryOpen} title={isPhotoRequest ? 'Request photos' : 'Raise Enquiry'}
        description={isPhotoRequest
          ? `Request photos of warehouse #${id}${place ? ` in ${[place.primary, place.city].filter((value, index, all) => all.indexOf(value) === index).join(', ')}` : ''}. Leave your details and our team will get in touch.`
          : `Interested in ${[address || place?.primary, place?.city].filter(Boolean).join(', ') || `warehouse ${id}`}? Leave your details and our team will get in touch about this warehouse.`}
        successMessage={isPhotoRequest ? 'Photo request sent successfully! Our team will contact you about this warehouse.' : 'Enquiry sent successfully! Our team will contact you soon.'}
        source={enquirySource} requireCompanyName
        onCloseAutoFocus={event => {
          event.preventDefault();
          enquiryTrigger.current?.focus({ preventScroll: true });
        }}
        analyticsContext={{ ...listingContext, placement: 'warehouse_card',
          cta_id: isPhotoRequest ? 'request_photos' : 'raise_enquiry', label: isPhotoRequest ? 'Request photos' : 'Raise Enquiry' }}
      />}
    </>
  );
};

export default WarehouseCard;
