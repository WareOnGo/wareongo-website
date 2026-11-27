const slugPattern = /^[a-z0-9]+(?:-+[a-z0-9]+)*$/;

const identity = (row, scope) => {
  if (!row || typeof row.slug !== 'string' || !slugPattern.test(row.slug)) return null;
  if (scope === 'micromarket') return typeof row.citySlug === 'string' && slugPattern.test(row.citySlug) ? `${row.citySlug}/${row.slug}` : null;
  return ['CITY', 'STATE'].includes(row.kind) ? `${row.kind}/${row.slug}` : null;
};

/** Validate join keys before replacing the published CMS snapshots.
 * A city losing its last listing is legitimate. A micromarket still present
 * under a different parent needs an explicit CMS correction, never a slug-only join.
 */
export function auditPublishedEditorialKeys(pages, geography, scope) {
  if (!['location', 'micromarket'].includes(scope)) throw new Error('Unknown editorial scope');
  const known = new Set(geography.map(row => identity(row, scope)).filter(Boolean));
  const seen = new Set();
  const unavailable = [];
  let matched = 0;
  for (const page of pages) {
    const key = identity(page, scope);
    if (!key) throw new Error(`Invalid published ${scope} CMS identity`);
    if (seen.has(key)) throw new Error(`Duplicate published ${scope} CMS identity: ${key}`);
    seen.add(key);
    if (known.has(key)) {
      matched++;
      continue;
    }
    const candidates = scope === 'micromarket'
      ? [...new Set(geography.filter(row => row.slug === page.slug).map(row => identity(row, scope)).filter(Boolean))]
      : [];
    if (candidates.length) {
      throw new Error(`Published micromarket CMS key ${key} does not match backend geography (${candidates.join(', ')}). Correct the CMS identity before building.`);
    }
    unavailable.push(key);
  }
  return { matched, unavailable };
}
