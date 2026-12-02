export interface WarehouseCopy {
  about: string;
  location: string;
  fit: string | null;
  faqs: { q: string; a: string }[];
  meta: string;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// Generation and source checks happen before storage. This is a render-time
// completeness guard for missing, damaged or partially populated API payloads.
// Copy is plain text; reject markup so visible FAQ answers match their JSON-LD.
function plainText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/\s+/g, ' ');
  if (!text || /[<>`*_]|https?:\/\/|\[[^\]]*\]\(/i.test(text)
    || /^(?:n\/?a|none|null|undefined|tbd|not (?:available|specified))\.?$/i.test(text)) return null;
  return text;
}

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

  // Concise, factual copy is approved for the full generation cohort. Length
  // and FAQ count do not determine a property's tier or the validity of its fit.
  // Keep structural checks above so missing or damaged sets still use templates.
  return { about, location, fit, faqs, meta };
}

/** Add the approved paragraph break without rewriting any saved sentences. */
export function warehouseAboutParagraphs(about: string): string[] {
  const sentences = about.split(/(?<=[.!?])\s+(?=[A-Z])/);
  return sentences.length > 3
    ? [sentences.slice(0, 3).join(' '), sentences.slice(3).join(' ')]
    : [about];
}
