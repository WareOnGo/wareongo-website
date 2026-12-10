import publishedPaths from './dist/warehouse-route-map.json';
import listingRoutes from './dist/listing-route-map.json';
import listingHubRedirects from './src/data/listingHubRedirects.json';
import { warehouseRedirect } from './src/lib/warehouseRoutes.mjs';
import { listingRedirect } from './src/lib/listingRoutes.mjs';

export const config = { matcher: ['/warehouse/:path*', '/listings/:path*'] };

// Vercel builds the frontend before bundling this middleware, so the maps and
// HTML belong to the same deployment. Undefined continues to the static file.
export default function middleware(request: Request) {
  if (new URL(request.url).pathname.startsWith('/listings/')) {
    return listingRedirect(request, listingRoutes, listingHubRedirects);
  }
  return warehouseRedirect(request, publishedPaths);
}
