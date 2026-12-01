import redirects from '@/data/listingHubRedirects.json';

export function listingHubRedirect(path: string, search = ''): string | undefined {
  const target = (redirects as Record<string, string>)[path];
  if (target) return target + search;
  const oldCity = '/listings/city/chhatrapati-sambhajinagar--aurangabad';
  return path.startsWith(oldCity + '/') ? '/listings/city/aurangabad' + path.slice(oldCity.length) + search : undefined;
}
