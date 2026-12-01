import redirects from '@/data/listingHubRedirects.json';

const targets: Record<string, string> = redirects;

export function listingHubRedirect(path: string, search = ''): string | undefined {
  const target = targets[path];
  if (target) return target + search;
  const cityPath = path.split('/').slice(0, 4).join('/');
  return targets[cityPath] ? targets[cityPath] + path.slice(cityPath.length) + search : undefined;
}
