import { listingHubs } from './listingHubs.generated';
import type { EditorialFaq } from './editorial';

export interface ListingHubCopy {
  path: string;
  kind: 'STATE' | 'CITY' | 'MICROMARKET';
  name: string;
  seoTitle: string;
  h1: string;
  metaDescription: string;
  contentLine: string;
  faqQuestion: string;
  faqAnswer: string;
  alternateNames: string[];
  status?: string;
}

const byPath = new Map(listingHubs.map(hub => [hub.path, hub]));
// Approved titles and copy must bypass the editorial punctuation/case normalizers.
export const getListingHubCopy = (path: string) => byPath.get(path);
export const fillListingCount = (text: string, total: number) =>
  text.split('{listings}').join(total.toLocaleString('en-IN'));

export function listingHubFaqs(existing: EditorialFaq[] = [], hub?: ListingHubCopy): EditorialFaq[] {
  if (!hub?.faqQuestion || !hub.faqAnswer) return existing;
  return [...existing.filter(faq => faq.q.trim().toLowerCase() !== hub.faqQuestion.trim().toLowerCase()),
    { q: hub.faqQuestion, a: hub.faqAnswer }];
}
