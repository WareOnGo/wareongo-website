const slug = '[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?';
const pathsByKind = {
  STATE: new RegExp(`^/listings/state/${slug}$`),
  CITY: new RegExp(`^/listings/city/${slug}$`),
  MICROMARKET: new RegExp(`^/listings/city/${slug}/${slug}$`),
};
const textFields = ['path', 'kind', 'name', 'seoTitle', 'h1', 'metaDescription', 'contentLine', 'faqQuestion', 'faqAnswer'];
const requiredFields = ['name', 'seoTitle', 'h1', 'metaDescription'];

/** Empty is valid when all headers are drafts; malformed responses must not replace build content. */
export function validateListingHubs(data) {
  if (!Array.isArray(data)) throw new Error('Listing headers endpoint returned an unexpected shape');
  const paths = new Set();
  for (const hub of data) {
    if (!hub || !textFields.every(field => typeof hub[field] === 'string')
      || !Object.hasOwn(pathsByKind, hub.kind) || !pathsByKind[hub.kind].test(hub.path)
      || paths.has(hub.path) || !requiredFields.every(field => hub[field].trim()) || hub.seoTitle.length > 60
      || !Array.isArray(hub.alternateNames) || !hub.alternateNames.every(name => typeof name === 'string' && name.trim())
      || Boolean(hub.faqQuestion.trim()) !== Boolean(hub.faqAnswer.trim())) {
      throw new Error(`Invalid listing header: ${hub?.path ?? '(missing path)'}`);
    }
    paths.add(hub.path);
  }
  return data;
}
