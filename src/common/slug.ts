export function normalizeSourceKey(parts: string[]): string {
  const tokens = parts
    .map((part) => normalizeSourceKeyPart(part))
    .filter((part) => part.length > 0);

  return tokens.length > 0 ? tokens.join('--') : 'unknown';
}

function normalizeSourceKeyPart(part: string): string {
  return part
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
