import { fillListingCount } from '@/data/listingHubs';
import type { EditorialFaq } from '@/data/editorial';

/**
 * Figures CMS copy may name instead of hard-coding, because they move with the
 * inventory: {listings} is the number of listings the page shows, {rent} its
 * asking-rent range. A page with too few rated listings to state a range drops
 * the sentence carrying {rent} instead of printing it with a gap.
 */
export const RENT_MIN_RATED = 5;

/** Land, plots and build-to-suit sites have no asking rent of their own. */
const isUnbuilt = (type: string | null | undefined) => /\b(land|plot|bts)\b|build[\s-]*to[\s-]*suit/i.test(type ?? '');

/** A listing card: `price` is the parsed rate, null when the listing has none. */
type RatedListing = { price: number | null; warehouseType?: string | null };

/** "Rs 44 to Rs 81": the lowest asking rent plus 10% to the highest plus 15%, in whole rupees. */
export function rentRangeLabel(listings: RatedListing[]): string | null {
  const rates = listings.filter(l => !isUnbuilt(l.warehouseType))
    .map(l => l.price).filter((rate): rate is number => rate !== null);
  if (rates.length < RENT_MIN_RATED) return null;
  return `Rs ${Math.round(Math.min(...rates) * 110 / 100)} to Rs ${Math.round(Math.max(...rates) * 115 / 100)}`;
}

const withoutSentencesContaining = (text: string, token: string) =>
  (text.match(/[^.!?]+(?:[.!?]+|$)\s*/g) ?? []).filter(s => !s.includes(token)).join('').trim();

export function fillInventoryPlaceholders(text: string, figures: { listings: number; rent: string | null }) {
  const counted = fillListingCount(text, figures.listings);
  if (!counted.includes('{rent}')) return counted;
  return figures.rent ? counted.split('{rent}').join(figures.rent) : withoutSentencesContaining(counted, '{rent}');
}

const fillStrings = <T>(value: T, fill: (text: string) => string): T => {
  if (typeof value === 'string') return fill(value) as T;
  if (Array.isArray(value)) return value.map(item => fillStrings(item, fill)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillStrings(item, fill)])) as T;
  }
  return value;
};

/** Every placeholder in a page's copy, filled from the listings that page shows. */
export function fillPageCopy<T extends { faqs: EditorialFaq[] }>(content: T, listings: RatedListing[]): T {
  const figures = { listings: listings.length, rent: rentRangeLabel(listings) };
  const filled = fillStrings(content, text => (text.includes('{') ? fillInventoryPlaceholders(text, figures) : text));
  return { ...filled, faqs: filled.faqs.filter(faq => faq.q.trim() && faq.a.trim()) };
}
