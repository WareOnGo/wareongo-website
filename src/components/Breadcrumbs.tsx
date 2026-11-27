import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Head } from 'vite-react-ssg';
import { ChevronRight, Ellipsis } from 'lucide-react';
import { SITE_URL } from '@/config/config';

export interface BreadcrumbItem {
  // Display label
  label: string;
  // Absolute site path (e.g. "/listings"). Omit for the current page (last item).
  path?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

interface BreadcrumbTrailProps extends BreadcrumbsProps {
  /** Position reserved for an ancestor whose label is still being loaded. */
  pendingAncestorAt?: number;
}

const Breadcrumbs = ({ items, className = '' }: BreadcrumbsProps) => {
  // BreadcrumbList JSON-LD — skip pathless intermediate items (Google requires a URL on
  // every item except optionally the last one). Positions renumber after the filter.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items
      .map((item, idx) => {
        const isLast = idx === items.length - 1;
        if (!item.path && !isLast) return null;
        const entry: { '@type': string; position: number; name: string; item?: string } = {
          '@type': 'ListItem',
          position: 0,
          name: item.label,
        };
        if (item.path) entry.item = `${SITE_URL}${item.path}`;
        return entry;
      })
      .filter((x): x is { '@type': string; position: number; name: string; item?: string } => x !== null)
      .map((entry, idx) => ({ ...entry, position: idx + 1 })),
  };

  return (
    <>
      <Head>
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Head>
      <BreadcrumbTrail items={items} className={className} />
    </>
  );
};

type TrailItem = BreadcrumbItem & { current: boolean; pending?: boolean };

export const BreadcrumbTrail = ({ items, className = '', pendingAncestorAt }: BreadcrumbTrailProps) => {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trail: TrailItem[] = items.flatMap((item, index) => [
    ...(index === pendingAncestorAt ? [{ label: 'Loading state', current: false, pending: true }] : []),
    { ...item, current: index === items.length - 1 },
  ]);
  const collapsible = trail.length > 3;

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (disclosure.current && !disclosure.current.contains(event.target as Node)) disclosure.current.open = false;
    };
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => {
      if (desktop.matches && disclosure.current) disclosure.current.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, []);

  const renderItem = (item: TrailItem, index: number, inDisclosure = false) => (
    <li key={`${item.label}-${index}`} className={`flex items-center gap-1 ${item.current ? 'min-w-0' : 'shrink-0'} ${
      collapsible && index > 0 && index < trail.length - 1 && !inDisclosure ? 'hidden md:flex' : ''
    }`}>
      {index > 0 && !inDisclosure && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-wareongo-slate/50" aria-hidden="true" />}
      {item.pending ? (
        <span className="inline-block h-4 w-20 rounded bg-ui-placeholder/10 motion-safe:animate-pulse" aria-label={item.label} />
      ) : item.path && !item.current ? (
        <Link to={item.path}
          className={`inline-flex min-h-11 items-center rounded hover:text-wareongo-blue focus:outline-none focus:ring-2 focus:ring-wareongo-blue/40 focus:ring-offset-2 transition-colors ${
            inDisclosure ? 'w-full px-3 py-2 hover:bg-ui-tint' : 'whitespace-nowrap md:min-h-0'
          }`}
          onClick={inDisclosure ? () => { if (disclosure.current) disclosure.current.open = false; } : undefined}>
          {item.label}
        </Link>
      ) : (
        <span aria-current={item.current ? 'page' : undefined} title={item.current ? item.label : undefined}
          className={item.current ? 'min-w-0 truncate text-wareongo-blue font-medium' : inDisclosure ? 'px-3 py-2' : 'whitespace-nowrap'}>
          {item.label}
        </span>
      )}
    </li>
  );

  return <nav aria-label="Breadcrumb" className={`relative min-w-0 ${className}`}>
    <ol className="flex min-h-11 flex-nowrap items-center gap-1 text-sm text-wareongo-slate md:min-h-0 md:flex-wrap">
      {trail[0] && renderItem(trail[0], 0)}
      {collapsible && <li className="flex shrink-0 items-center gap-1 md:hidden">
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-wareongo-slate/50" aria-hidden="true" />
        {/* Native details keeps every ancestor usable without JavaScript. Both
            responsive presentations and the full JSON-LD use the same items. */}
        <details key={items.map(item => item.path ?? item.label).join('|')} ref={disclosure} className="group/breadcrumb"
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
          }}
          onKeyDown={event => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.preventDefault();
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }
          }}>
          <summary aria-label="More breadcrumb levels"
            className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-ui-tint group-open/breadcrumb:bg-ui-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-accent [&::-webkit-details-marker]:hidden">
            <Ellipsis className="h-5 w-5" aria-hidden="true" />
          </summary>
          {/* Above the sticky listing filters (40), below the main navigation (50). */}
          <ol className="absolute left-0 top-full z-[45] mt-1 max-h-[60dvh] w-64 max-w-full overflow-y-auto rounded-xl border border-ui-outline bg-ui-surface p-2">
            {trail.slice(1, -1).map((item, index) => renderItem(item, index + 1, true))}
          </ol>
        </details>
      </li>}
      {trail.slice(1).map((item, index) => renderItem(item, index + 1))}
    </ol>
  </nav>;
};

export default Breadcrumbs;
