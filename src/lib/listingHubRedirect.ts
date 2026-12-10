import redirects from '@/data/listingHubRedirects.json';
import { hubRedirectTarget } from '@/lib/listingRoutes.mjs';

const targets: Record<string, string> = redirects;

export function listingHubRedirect(path: string, search = ''): string | undefined {
  return hubRedirectTarget(targets, path, search);
}

/** A merged hub permanently redirects; nothing should build, list or link it. */
export const isRetiredListingHub = (path: string) => listingHubRedirect(path) !== undefined;

/** Link straight to the page a retired hub now redirects to. */
export const finalListingPath = (path: string) => listingHubRedirect(path) ?? path;
