import { useSyncExternalStore } from 'react';
import type { WarehouseFilters } from '@/lib/listingSearch';
import type { Micromarket } from '@/services/micromarketsAPI';

const BREAK_ROWS = [
  { kind: 'shortlist', row: 4 },
  { kind: 'micromarkets', row: 8 },
  { kind: 'callback', row: 12 },
] as const;
export type ListingBreakKind = typeof BREAK_ROWS[number]['kind'];

/** Each API batch is its own grid, so its final partial row still counts. */
export function listingBreakPositions(cardCount: number, rowsBefore: number, columns: number) {
  const rowsAfter = rowsBefore + Math.ceil(cardCount / columns);
  return BREAK_ROWS.filter(({ row }) => row > rowsBefore && row <= rowsAfter)
    .map(({ kind, row }) => ({ kind, after: Math.min((row - rowsBefore) * columns, cardCount) }));
}

function subscribe(listener: () => void) {
  const queries = [window.matchMedia('(min-width: 768px)'), window.matchMedia('(min-width: 1024px)')];
  queries.forEach(query => query.addEventListener('change', listener));
  return () => queries.forEach(query => query.removeEventListener('change', listener));
}

export function useListingColumns() {
  return useSyncExternalStore(subscribe, () => window.matchMedia('(min-width: 1024px)').matches
    ? 3 : window.matchMedia('(min-width: 768px)').matches ? 2 : 1, () => 3);
}

const canonical = (value: string | null) => (value || '').trim().toLowerCase().replace(/^bangalore$/, 'bengaluru');

/** Counts come from the inventory endpoint, never the currently loaded batch. */
export function listingBreakMarkets(markets: Micromarket[], filters: WarehouseFilters) {
  return markets.filter(market => market.hasPage && market.citySlug && market.listings > 0
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(market.slug)
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(market.citySlug)
    && (!filters.city || canonical(market.parentCity) === canonical(filters.city))
    && (!filters.state || canonical(market.parentState) === canonical(filters.state))
    && !(filters.micromarket === market.slug && canonical(market.parentCity) === canonical(filters.city)))
    .sort((a, b) => b.listings - a.listings || a.name.localeCompare(b.name))
    .slice(0, 8);
}

export function listingEnquiryLocation(filters: WarehouseFilters) {
  return [filters.micromarket?.replace(/-/g, ' '), filters.city, filters.state].filter(Boolean).join(', ');
}

/** One chip in the "Warehouses near {micromarket}" block. */
export interface NearbyPlace { name: string; path: string; listings: number }
export interface NearbyMicromarkets { name: string; markets: NearbyPlace[]; city: NearbyPlace | null }

type Point = { latitude?: number | null; longitude?: number | null };
const inIndia = ({ latitude, longitude }: Point) => typeof latitude === 'number' && typeof longitude === 'number'
  && latitude > 6 && latitude < 38 && longitude > 68 && longitude < 98;

/** Mean pin of a market's listings with a usable map pin, or null without any. */
export function listingCentroid(ids: number[], pins: Map<number, Point>): { latitude: number; longitude: number } | null {
  const points = ids.flatMap(id => { const pin = pins.get(id); return pin && inIndia(pin) ? [pin as Required<Point>] : []; });
  if (!points.length) return null;
  return { latitude: points.reduce((sum, p) => sum + p.latitude, 0) / points.length,
    longitude: points.reduce((sum, p) => sum + p.longitude, 0) / points.length };
}

const distanceKm = (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) => {
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

/** Chips before the closing "All of {City}" one: four, so every chip shows at the widest grid. */
export const NEARBY_MARKET_LIMIT = 4;

/**
 * Other micromarket pages in the same city, nearest first by the mean pin of
 * their listings; markets without pins follow, by listing count. `isLive`
 * rejects merged or unbuilt pages.
 */
export function nearbyMicromarkets(
  self: Pick<Micromarket, 'slug' | 'citySlug' | 'listingIds'>,
  markets: Pick<Micromarket, 'name' | 'slug' | 'citySlug' | 'listingIds' | 'listings' | 'hasPage'>[],
  pins: Map<number, Point>,
  isLive: (path: string) => boolean = () => true,
): NearbyPlace[] {
  const origin = listingCentroid(self.listingIds ?? [], pins);
  return markets
    .filter(m => m.hasPage && m.citySlug === self.citySlug && m.slug !== self.slug && m.listings > 0
      && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(m.slug) && !['peb', 'rcc'].includes(m.slug)
      && isLive(`/listings/city/${m.citySlug}/${m.slug}`))
    .map(m => {
      const centre = origin && listingCentroid(m.listingIds ?? [], pins);
      return { market: m, distance: origin && centre ? distanceKm(origin, centre) : Infinity };
    })
    .sort((a, b) => a.distance - b.distance || b.market.listings - a.market.listings || a.market.name.localeCompare(b.market.name))
    .slice(0, NEARBY_MARKET_LIMIT)
    .map(({ market }) => ({ name: market.name, path: `/listings/city/${market.citySlug}/${market.slug}`, listings: market.listings }));
}
