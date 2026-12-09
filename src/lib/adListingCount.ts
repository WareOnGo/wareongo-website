/** Resolve inventory placeholders and historical count claims without changing rents or timings. */
export function adListingText(text: string, count: number | undefined): string {
  if (count == null || !Number.isSafeInteger(count) || count < 0) return text;
  const formatted = count.toLocaleString('en-IN');
  return text.split('{listings}').join(formatted)
    .replace(/\b\d[\d,]*\+?(?=\s+(?:(?:verified|available|live|industrial)[,\s]+)*(?:warehouses?|godowns?|sheds?|listings?)\b)/gi, formatted);
}

export function adListingDescription(text: string, count: number | undefined, place: string, sheds = false): string {
  const resolved = adListingText(text, count);
  if (count == null || !Number.isSafeInteger(count) || count < 0) return resolved;
  if (text.includes('{listings}') || /\b\d[\d,]*\+?\s+(?:(?:verified|available|live|industrial)[,\s]+)*(?:warehouses?|godowns?|sheds?|listings?)\b/i.test(text)) return resolved;
  return `${count.toLocaleString('en-IN')} ${sheds ? 'industrial sheds' : 'warehouses'} in ${place}. ${resolved}`;
}
