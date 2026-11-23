import { LocationListingsSkeleton, OverviewSkeleton } from '@/components/LocationPageSkeletons';
import { Outlet, useLocation, useMatches, useNavigation, useNavigationType } from "react-router-dom";
import { listingScrollPosition } from '@/lib/listingScroll';
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/context/AuthContext";
import AnalyticsInteractions from "@/components/AnalyticsInteractions";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import { isMicromarketAdPath } from "@/data/micromarketAdRoutes";
import { siteWhatsAppMessage } from "@/lib/whatsappMessage";
import { useToast } from '@/hooks/use-toast';
import {
  ListingsSkeleton,
  WarehouseDetailSkeleton,
} from "@/components/PageSkeletons";

// The toast store queues messages while the optional UI chunk is downloading.
const Toaster = lazy(() => import("@/components/ui/toaster").then((m) => ({ default: m.Toaster })));

const ClientToaster = () => {
  const { toasts } = useToast();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { if (toasts.length > 0) setMounted(true); }, [toasts.length]);
  // Start after hydration and the first message, then keep the host mounted
  // across navigation so dismissal timers and later messages behave as before.
  return mounted ? <Suspense fallback={null}><Toaster /></Suspense> : null;
};

const queryClient = new QueryClient();

const ScrollToTop = () => {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const scrollContext = useRef({ key, navigationType });
  scrollContext.current = { key, navigationType };
  const previous = useRef({ pathname, hash });
  useEffect(() => {
    // The browser owns the initial document position. A reader may already be
    // using the static cards before hydration; never jump away from that click.
    const unchanged = previous.current.pathname === pathname && previous.current.hash === hash;
    previous.current = { pathname, hash };
    if (unchanged && !hash) return;
    // The listing restores its cached chunks before returning to this position.
    if (scrollContext.current.navigationType === 'POP' && /^\/listings(?:\/|$)/.test(pathname)
      && listingScrollPosition(scrollContext.current.key) !== undefined) return;
    // Run after the destination has mounted, including its own mount effects.
    const frame = requestAnimationFrame(() => {
      const target = hash ? document.getElementById(hash.slice(1)) : null;
      if (target) target.scrollIntoView();
      else if (!hash) window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);
  return null;
};

// Pending-navigation skeleton: react-router blocks the outgoing page until the
// next route's loader resolves. Instead of leaving the user staring at the old
// page, show a skeleton matched to the route they're heading to.
const skeletonForPath = (pathname: string) => {
  if (pathname.startsWith("/warehouse/")) return <WarehouseDetailSkeleton />;
  if (pathname === "/listings") return <ListingsSkeleton />;
  if (pathname.startsWith("/listings/")) return <LocationListingsSkeleton pathname={pathname} />;
  if (pathname.startsWith("/overview/")) return <OverviewSkeleton pathname={pathname} />;
  return null;
};

const isLoaderRoute = (pathname: string) =>
  pathname.startsWith("/warehouse/") || pathname === "/listings" || pathname.startsWith("/listings/") || pathname.startsWith("/overview/");

const NavigationContent = () => {
  const navigation = useNavigation();
  const location = useLocation();
  const target = navigation.location?.pathname.replace(/\/+$/, '') || '/';
  // Paging/filtering owns its inline result skeleton; only replace the whole
  // page when navigating to a different pathname.
  const navigating = navigation.state === "loading" && target !== (location.pathname.replace(/\/+$/, '') || '/');
  const pending = navigating && isLoaderRoute(target);
  const label = target.startsWith('/warehouse/') ? 'Loading warehouse details'
    : target.startsWith('/overview/') ? 'Loading overview' : 'Loading listings';
  useEffect(() => {
    if (!pending) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [pending]);
  return (
    <>
      <div hidden={pending}><Outlet /></div>
      {navigating && !pending && (
        <div role="status" aria-label="Loading page" className="fixed inset-x-0 top-0 z-[60] h-1 bg-wareongo-blue/15">
          <div className="h-full w-1/3 bg-wareongo-blue animate-pulse motion-reduce:animate-none" />
          <span className="sr-only">Loading page…</span>
        </div>
      )}
      {pending && (
        <div className="fixed inset-0 z-[60] bg-wareongo-ivory overflow-y-auto" aria-busy="true" data-analytics-sections="off">
          <span role="status" aria-label={label} className="sr-only">
            {label}…
          </span>
          <div className="min-h-full flex flex-col">
            <Navbar />
            {skeletonForPath(target)}
            <Footer />
          </div>
        </div>
      )}
    </>
  );
};

// Ad pages render their own button (campaign line and location message);
// CMS/ad previews and the admin panel are internal. Careers owns its application
// destinations rather than sending candidates to the warehouse sales line.
const SiteWhatsAppButton = () => {
  const matches = useMatches();
  const path = useLocation().pathname.replace(/\/+$/, '') || '/';
  if (path === '/careers' || path === '/bangalore' || isMicromarketAdPath(path) || /^\/(preview|admin-panel)(\/|$)/.test(path)) return null;
  return <WhatsAppButton message={siteWhatsAppMessage(path, matches[matches.length - 1]?.data)} />;
};

const RootLayout = () => (
  <AuthProvider>
    <QueryClientProvider client={queryClient}>
      <ClientToaster />
      <ScrollToTop />
      <AnalyticsInteractions />
      <NavigationContent />
      <SiteWhatsAppButton />
    </QueryClientProvider>
  </AuthProvider>
);

export default RootLayout;
