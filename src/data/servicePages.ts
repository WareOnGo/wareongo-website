import type { BlogBlock, BlogFaq, BlogImage } from './blogs';
import type { ServiceSlug } from './serviceCatalog';
import { servicePages as generated } from './servicePages.generated';
import { normalizeContentPunctuation } from '@/lib/contentPunctuation';
import { normalizeHeadingCase } from '@/lib/headingCase';

export interface ServicePage {
  slug: ServiceSlug;
  title: string;
  seoTitle: string;
  description: string;
  summary: string;
  keywords: string[];
  blocks: BlogBlock[];
  faqs: BlogFaq[];
  author?: string | null;
  thumbnail?: BlogImage | null;
  related?: string[];
  datePublished?: string | null;
  dateModified?: string | null;
  sortOrder?: number;
}

export const servicePages: ServicePage[] = normalizeHeadingCase(normalizeContentPunctuation(generated));
export const getServiceBySlug = (slug: string) => servicePages.find(p => p.slug === slug);
