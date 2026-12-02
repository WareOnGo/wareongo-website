export interface WarehouseCopy {
  about: string;
  location: string;
  fit: string | null;
  faqs: { q: string; a: string }[];
  meta: string;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// Generation and factual review happen before storage. This is a render-time
// completeness guard for missing, damaged or partially populated API payloads.
// Copy is plain text; reject markup so visible FAQ answers match their JSON-LD.
function plainText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/\s+/g, ' ');
  if (!text || /[<>`*_]|https?:\/\/|\[[^\]]*\]\(/i.test(text)
    || /^(?:n\/?a|none|null|undefined|tbd|not (?:available|specified))\.?$/i.test(text)) return null;
  return text;
}

const wordCount = (text: string) => text.split(/\s+/).length;
const within = (value: number, min: number, max: number) => value >= min && value <= max;

/** Keep the template as one coherent fallback if the saved set is inadequate. */
export function resolveWarehouseCopy(value: unknown): WarehouseCopy | null {
  if (!record(value)) return null;
  const about = plainText(value.about);
  const location = plainText(value.location);
  const meta = plainText(value.meta);
  const fit = value.fit == null || value.fit === '' ? null : plainText(value.fit);
  if (!about || !location || !meta || (value.fit != null && value.fit !== '' && !fit)) return null;
  if (!Array.isArray(value.faqs) || !within(value.faqs.length, 2, 4)) return null;
  const faqs: WarehouseCopy['faqs'] = [];
  for (const item of value.faqs) {
    if (!record(item)) return null;
    const q = plainText(item.q), a = plainText(item.a);
    if (!q || !a) return null;
    faqs.push({ q, a });
  }
  if (new Set(faqs.map(({ q }) => q.toLowerCase())).size !== faqs.length) return null;

  // The stored contract uses 4 FAQs for tier A, 3 for tier B and 2 for BTS.
  // These are the PRD ranges, including the approved shorter tier-B exception.
  const tierA = faqs.length === 4, bts = faqs.length === 2;
  if (!within(wordCount(about), tierA ? 120 : bts ? 90 : 80, tierA ? 180 : bts ? 110 : 100)
    || !within(wordCount(location), 40, tierA || bts ? 70 : 50)
    || (!tierA && fit)
    || !within(wordCount([about, location, fit].filter(Boolean).join(' ')),
      tierA ? 160 : bts ? 130 : 120, tierA ? 250 : bts ? 180 : 150)
    || !within(Array.from(meta).length, 140, 155)) return null;
  return { about, location, fit, faqs, meta };
}

/** Add the approved paragraph break without rewriting any saved sentences. */
export function warehouseAboutParagraphs(about: string): string[] {
  const sentences = about.split(/(?<=[.!?])\s+(?=[A-Z])/);
  return sentences.length > 3
    ? [sentences.slice(0, 3).join(' '), sentences.slice(3).join(' ')]
    : [about];
}
