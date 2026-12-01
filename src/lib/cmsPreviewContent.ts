import { normalizeHeadingCase } from './headingCase';
import { normalizeContentPunctuation } from './contentPunctuation';
import type { Blog } from '@/data/blogs';
import type { BlogSummary } from '@/data/blogSummaries';
import type { ServicePage } from '@/data/servicePages';
import { SERVICE_PAGES } from '@/data/serviceCatalog';
import type { LegalContent } from '@/data/legalPages';
import type { CareersContent } from '@/data/careers';
import type { LocationPageContent } from '@/data/locationPages';
import type { MicromarketContent } from '@/data/micromarkets';
import { buildBlogSummaries } from '../../scripts/lib/blog-summaries.mjs';
import { replaceBlogWarehousePhotos } from '../../scripts/lib/blog-images.mjs';

export type CmsPreviewContent =
  | { type: 'blog'; content: Blog; indexEntries?: BlogSummary[] }
  | { type: 'service'; content: ServicePage }
  | { type: 'legal'; content: LegalContent }
  | { type: 'careers'; content: CareersContent }
  | { type: 'city' | 'state'; content: LocationPageContent }
  | { type: 'micromarket'; content: MicromarketContent };

// Match the CMS server-action request limit; a valid native save can exceed
// the separate AI writing import limit of 750 KB.
const MAX_PREVIEW_BYTES = 1_048_576;

/** Drafts allow unfinished text. They use the same display transforms as builds. */
export function readCmsPreview(value: unknown, view = 'page'): CmsPreviewContent {
  if (!value || typeof value !== 'object' || new TextEncoder().encode(JSON.stringify(value)).byteLength > MAX_PREVIEW_BYTES) throw new Error('Invalid preview');
  const { type, content: input } = value as { type: string; content: Record<string, unknown> };
  if (view !== 'page' && !(type === 'blog' && view === 'index')) throw new Error('Unknown preview view');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid preview');
  // Native CMS schemas trim authored text on save. Optional editorial inputs
  // are empty strings in the form and absent/null in the published payload.
  const trim = (item: unknown): unknown => typeof item === 'string' ? item.trim()
    : Array.isArray(item) ? item.map(trim)
      : item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).map(([key, child]) => [key, trim(child)])) : item;
  const content = trim(input) as Record<string, unknown>;
  const strings = (...keys: string[]) => {
    if (keys.some(key => typeof content[key] !== 'string')) throw new Error('Invalid preview text');
  };
  const arrays = (...keys: string[]) => {
    if (keys.some(key => !Array.isArray(content[key]))) throw new Error('Invalid preview list');
  };
  strings('slug', 'seoTitle');
  if (type === 'blog' || type === 'service') {
    strings('title', 'summary', 'description');
    arrays('blocks', 'faqs', 'keywords');
    if (type === 'blog') {
      strings('dateModified');
      arrays('related');
      content.updated = content.dateModified;
      content.published = content.datePublished || undefined;
    } else if (!Object.prototype.hasOwnProperty.call(SERVICE_PAGES, String(content.slug))) throw new Error('Unknown service');
  } else if (type === 'careers') {
    strings('description', 'title', 'intro', 'cultureTitle', 'cultureDescription', 'applicationEmail');
    for (const key of ['interestTitle', 'interestDescription', 'interestSubmitLabel', 'interestSuccessMessage']) {
      if (content[key] !== undefined && typeof content[key] !== 'string') throw new Error('Invalid careers preview text');
    }
    arrays('roles');
    if (content.slug !== 'careers' || (content.roles as unknown[]).length > 100) throw new Error('Invalid careers preview');
    const ids = new Set<string>();
    for (const role of content.roles as Record<string, unknown>[]) {
      if (!role || ['id', 'title', 'department', 'summary', 'location', 'employmentType', 'applyUrl'].some(key => typeof role[key] !== 'string')
        || ['duration', 'compensation'].some(key => role[key] !== undefined && typeof role[key] !== 'string')
        || typeof role.isOpen !== 'boolean' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(role.id)) || ids.has(String(role.id))) throw new Error('Invalid role preview');
      ids.add(String(role.id));
    }
  } else if (type === 'legal') {
    strings('title', 'description', 'effectiveDate', 'updated', 'notice');
    arrays('blocks');
    if (!['privacy-policy', 'terms-of-service'].includes(String(content.slug))) throw new Error('Unknown legal page');
  } else if (['city', 'state', 'micromarket'].includes(type)) {
    strings('h1', 'metaDescription', 'heroProse');
    arrays('faqs', 'relatedBlogs');
    if (!/^[a-z0-9]+(?:-+[a-z0-9]+)*$/.test(String(content.slug))) throw new Error('Choose a location');
    if (type === 'micromarket') strings('citySlug');
    else content.kind = type === 'city' ? 'CITY' : 'STATE';
    for (const key of ['heroEyebrow', 'marketHeading', 'marketProse', 'rentsHeading', 'rentsProse', 'specHeading', 'specProse', 'inventoryHeading', 'corridorHeading', 'corridorProse', 'complianceHeading', 'complianceProse', 'citiesHeading', 'accessHeading', 'accessProse', 'accessCaption']) {
      if (content[key] === '') content[key] = undefined;
    }
    // Draft access rows may be half-typed: keep every row with any text, in order.
    const cells = ['point', 'nearest', 'distance', 'why'] as const;
    content.accessRows = Array.isArray(content.accessRows)
      ? content.accessRows.flatMap((row: unknown) => {
        if (!row || typeof row !== 'object') return [];
        const values = Object.fromEntries(cells.map(key => {
          const cell = (row as Record<string, unknown>)[key];
          return [key, typeof cell === 'string' ? cell : ''];
        }));
        return cells.some(key => values[key]) ? [values] : [];
      })
      : undefined;
  } else throw new Error('Unknown preview type');
  let indexEntries: BlogSummary[] | undefined;
  if (type === 'blog' && view === 'index') {
    const entries = (value as { indexEntries?: unknown }).indexEntries;
    if (!Array.isArray(entries) || entries.length > 1000 || entries.some(entry => !entry || ['slug', 'title', 'description', 'updated'].some(key => typeof entry[key] !== 'string'))) throw new Error('Invalid blog index');
    const summaries = buildBlogSummaries(entries.map(entry => ({
      ...entry, blocks: entry.firstImage ? [{ kind: 'images', images: [entry.firstImage] }] : [],
    })));
    indexEntries = normalizeHeadingCase(normalizeContentPunctuation(trim(summaries))) as BlogSummary[];
  }
  const displayContent = type === 'blog' ? replaceBlogWarehousePhotos(content) : content;
  return { type, content: normalizeHeadingCase(normalizeContentPunctuation(displayContent)), ...(indexEntries ? { indexEntries } : {}) } as unknown as CmsPreviewContent;
}
