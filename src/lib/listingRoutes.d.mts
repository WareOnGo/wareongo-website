export interface ListingRouteMap {
  /** Every published listing path, mapped to its number of catalogue pages. */
  pages: Record<string, number>;
  /** City slug to state slug, kept for cities that have since lost their listings. */
  cityStates?: Record<string, string>;
}
export type ListingHubRedirects = Record<string, string>;

export const HELD_TYPE_PAGES: readonly string[];
export function typePageParent(path: string): string | null;
export function listingCanonicalPath(path: string): string | null;
export function hubRedirectTarget(redirects: ListingHubRedirects, path: string, search?: string): string | undefined;
export function listingRedirectTarget(pathname: string, search: string, routes: ListingRouteMap, redirects: ListingHubRedirects): string | undefined;
export function listingRedirect(request: Request, routes: ListingRouteMap, redirects: ListingHubRedirects): Response | undefined;
export function pageLinkItems(currentPage: number, totalPages: number): (number | 'gap')[];
