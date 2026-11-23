/**
 * Section reach on every page: one `section_view` per marked block per page view.
 *
 * Mark a block with `data-analytics-section="snake_case_id"`. Reuse an existing
 * id when the block plays the same role on another page type (`hero`, `faq`,
 * `request_cta`, `footer`...) so reach compares across pages by `page_type`.
 *
 * A block counts once at least half of it is on screen (or, when it is taller
 * than the screen, once it fills at least half the viewport) continuously for
 * one second in a foreground tab. Each id reports once per page view; a new
 * sanitized URL, which is also a new Google page view, makes every id eligible
 * again. Blocks inside `[data-analytics-sections="off"]` (navigation skeletons)
 * never count. Google's automatic 90% `scroll` event is unchanged.
 */
import { ANALYTICS_PAGE_EVENT, analyticsPageContext, safeUrl, trackEvent } from './analytics';

export const SECTION_ATTRIBUTE = 'data-analytics-section';
export const SECTION_DWELL_MS = 1000;
const SELECTOR = `[${SECTION_ATTRIBUTE}]`;
const OFF = '[data-analytics-sections="off"]';
const VISIBLE_SHARE = 0.5;
const VALID_ID = /^[a-z][a-z0-9_]{0,39}$/;

/** Half the block, or half the viewport for a block taller than it. */
export function sectionInView(rect: Pick<DOMRectReadOnly, 'top' | 'bottom' | 'left' | 'right' | 'width' | 'height'>,
  viewportWidth: number, viewportHeight: number) {
  if (rect.width <= 0 || rect.height <= 0 || viewportHeight <= 0) return false;
  const visibleWidth = Math.min(rect.right, viewportWidth) - Math.max(rect.left, 0);
  const visibleHeight = Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0);
  return visibleWidth > 0 && visibleHeight >= VISIBLE_SHARE * Math.min(rect.height, viewportHeight);
}

const tracked = (element: Element) => !element.closest(OFF);
/** Only the documented snake_case vocabulary is sent; anything else is ignored. */
const sectionId = (element: Element) => {
  const id = element.getAttribute(SECTION_ATTRIBUTE)?.trim() || '';
  return VALID_ID.test(id) ? id : '';
};
const rendered = (element: Element) => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; };

/** Starts the document-wide observer. Returns its cleanup. */
export function startSectionViews(): () => void {
  if (typeof window === 'undefined' || typeof IntersectionObserver !== 'function') return () => {};
  const observed = new Set<Element>();
  const near = new Set<Element>();
  const timers = new Map<Element, number>();
  let seen = new Set<string>();
  let page = '';
  let href = '';
  let frame = 0;
  let scanTimer = 0;
  let dirty = true;

  const stopTimer = (element: Element) => {
    const timer = timers.get(element);
    if (timer === undefined) return;
    window.clearTimeout(timer);
    timers.delete(element);
  };
  const stopTimers = () => { timers.forEach(timer => window.clearTimeout(timer)); timers.clear(); };
  /** The sanitized URL is the page-view boundary, matching Google's history page views. */
  const currentPage = () => {
    if (window.location.href === href) return page;
    href = window.location.href;
    const url = safeUrl(href);
    if (url !== page) { page = url; seen = new Set(); stopTimers(); }
    return url;
  };
  const inView = (element: Element) => document.visibilityState === 'visible' && element.isConnected
    && sectionInView(element.getBoundingClientRect(), window.innerWidth, window.innerHeight);

  const report = (element: Element) => {
    timers.delete(element);
    const id = sectionId(element);
    const armedOn = page;
    const url = currentPage();
    // A navigation during the dwell starts a new page view; the next measurement re-arms.
    if (url !== armedOn || !id || seen.has(id) || !inView(element)) return;
    // PageHead owns the page context. Until it describes this URL, wait: its
    // page event re-measures and re-arms rather than reporting under the old page.
    if (analyticsPageContext().page_location !== url) return;
    seen.add(id);
    // Position among blocks rendered in this layout (hidden mobile/desktop variants excluded).
    const position = [...document.querySelectorAll(SELECTOR)].filter(node => tracked(node) && rendered(node)).indexOf(element) + 1;
    trackEvent('section_view', { section_id: id, section_position: position || undefined });
  };

  const scan = () => {
    dirty = false;
    const current = new Set([...document.querySelectorAll(SELECTOR)].filter(tracked));
    for (const element of observed) {
      if (current.has(element)) continue;
      io.unobserve(element); observed.delete(element); near.delete(element); stopTimer(element);
    }
    for (const element of current) if (!observed.has(element)) { observed.add(element); io.observe(element); }
  };

  const measure = () => {
    frame = 0;
    if (dirty) scan();
    currentPage();
    for (const element of observed) {
      const id = sectionId(element);
      if (!near.has(element) || !id || seen.has(id) || !inView(element)) stopTimer(element);
      else if (!timers.has(element)) timers.set(element, window.setTimeout(() => report(element), SECTION_DWELL_MS));
    }
  };
  const schedule = () => { if (!frame) frame = window.requestAnimationFrame(measure); };

  // Threshold 0 only tracks which blocks are near the viewport; the exact
  // half-visible rule is measured on scroll so very tall blocks still count.
  const io = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) near.add(entry.target);
      else { near.delete(entry.target); stopTimer(entry.target); }
    }
    schedule();
  });
  // Routes, deferred chunks and loaded data add blocks after hydration. Head
  // updates are included because PageHead's title change follows new context.
  const mutations = new MutationObserver(() => {
    if (scanTimer) return;
    scanTimer = window.setTimeout(() => { scanTimer = 0; dirty = true; schedule(); }, 150);
  });
  const visibility = () => {
    if (document.visibilityState === 'visible') schedule();
    else stopTimers();
  };

  mutations.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: [SECTION_ATTRIBUTE, 'hidden'] });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  // A new page view can keep identical DOM and scroll (a query-only change), so
  // listen for the recorded page itself rather than waiting for a mutation.
  window.addEventListener(ANALYTICS_PAGE_EVENT, schedule);
  document.addEventListener('visibilitychange', visibility);
  schedule();

  return () => {
    io.disconnect(); mutations.disconnect(); stopTimers();
    if (frame) window.cancelAnimationFrame(frame);
    if (scanTimer) window.clearTimeout(scanTimer);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    window.removeEventListener(ANALYTICS_PAGE_EVENT, schedule);
    document.removeEventListener('visibilitychange', visibility);
  };
}
