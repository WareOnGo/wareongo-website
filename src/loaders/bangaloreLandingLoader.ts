import { getLocationPageContent } from '@/data/locationPages';
import { applyStatOverrides } from '@/lib/micromarketStats';
import type { CityOverviewStats } from '@/services/cityOverview';
import type { DerivedStats } from '@/services/derivedStats';
import { locationStats } from '@/services/locationsAPI';
import { warehouseAPI } from '@/services/warehouseAPI';

export async function readBangaloreListingCount(signal?: AbortSignal): Promise<number> {
  const result = await warehouseAPI.getWarehouses(1, 1, { city: 'Bengaluru', locationMatch: 'exact' }, signal, 'live');
  const count = result.pagination.totalItems;
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid Bangalore listing count.');
  return count;
}

export interface BangaloreLandingData {
  stats: DerivedStats;
  cityOverview?: CityOverviewStats;
}

/** Reuse the city overview's figures without loading its warehouse catalogue. */
export async function bangaloreLandingLoader(): Promise<BangaloreLandingData | null> {
  try {
    const [location, listingCount] = await Promise.all([locationStats('CITY', 'bengaluru'), readBangaloreListingCount()]);
    if (!location) throw new Error('Bangalore city statistics are unavailable.');

    const cityOverview = location.cityOverview;
    const content = getLocationPageContent('CITY', 'bengaluru');
    const stats = applyStatOverrides(
      cityOverview
        ? { ...location, ...cityOverview.summary, peers: cityOverview.comparisonCities }
        : location,
      content?.statOverrides,
    );

    return { stats: { ...stats, listings: listingCount }, cityOverview };
  } catch (error) {
    // A build must not publish missing figures. In the browser, keep the shell
    // available for review and let the visitor retry the statistics request.
    if (import.meta.env.SSR) throw error;
    console.warn('Unable to load Bangalore statistics.', error);
    return null;
  }
}
