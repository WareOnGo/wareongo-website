import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { pageLinkItems } from '@/lib/listingRoutes.mjs';

export type PageLinkDirection = 'prev' | 'next' | 'jump';

/**
 * A plain row of page links under "Load more". Every entry is a real anchor
 * in the server-rendered HTML, so crawlers reach each back page without
 * running a script. Page one's href is supplied clean by the caller.
 */
export default function PageNumberLinks({ currentPage, totalPages, hrefForPage, onNavigate }: {
  currentPage: number;
  totalPages: number;
  hrefForPage: (page: number) => string;
  onNavigate?: (page: number, direction: PageLinkDirection) => void;
}) {
  const items = pageLinkItems(currentPage, totalPages);
  if (!items.length) return null;
  const link = (page: number, direction: PageLinkDirection, label: string, rel?: 'prev' | 'next') => (
    <Link key={`${direction}-${page}`} to={hrefForPage(page)} rel={rel} data-analytics-ignore
      className="inline-flex min-h-11 items-center px-1 text-wareongo-blue underline underline-offset-4 hover:text-wareongo-slate"
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        // Modified clicks keep native new-tab/window behaviour.
        if (!onNavigate || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onNavigate(page, direction);
      }}>{label}</Link>
  );
  return (
    <nav aria-label="Result pages" data-listing-pages className="flex flex-wrap items-center justify-center gap-x-3 text-sm">
      {currentPage > 1 && link(currentPage - 1, 'prev', '< Prev', 'prev')}
      {items.map((item, index) => item === 'gap'
        ? <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-wareongo-slate">…</span>
        : item === currentPage
          ? <span key={item} aria-current="page" className="inline-flex min-h-11 items-center px-1 font-semibold text-wareongo-blue">{item}</span>
          : link(item, 'jump', String(item)))}
      {currentPage < totalPages && link(currentPage + 1, 'next', 'Next >', 'next')}
    </nav>
  );
}
