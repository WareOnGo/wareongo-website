import { useLoaderData } from 'react-router-dom';
import { useCallback } from 'react';
import { useAdInventoryRefresh } from '@/hooks/useAdInventoryRefresh';
import { readAdListingCount } from '@/loaders/micromarketLandingLoader';
import BangaloreLanding from './BangaloreLanding';
import { getBangaloreAdPage } from '@/data/adPages';
import { getMicromarketAdPage, micromarketAdContent, type MicromarketLandingData } from '@/data/micromarketAdPages';

export default function MicromarketLanding() {
  const seed = useLoaderData() as MicromarketLandingData;
  const page = getMicromarketAdPage(seed.slug, seed.citySlug)!;
  const refresh = useCallback(async (signal: AbortSignal) => {
    const listingCount = await readAdListingCount(page, signal);
    return { ...seed, listingCount, marketCounts: { ...seed.marketCounts, [page.slug]: listingCount,
      ...(page.slug === 'electronic-city-jigani-bommasandra' ? { 'hosur-road': listingCount } : {}),
    } };
  }, [page, seed]);
  const data = useAdInventoryRefresh(seed, refresh);
  return <BangaloreLanding key={page.slug} content={micromarketAdContent(getBangaloreAdPage(), page, data)} market={{ page, data }} />;
}
