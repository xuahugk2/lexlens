import { normalizeForSearch } from './normalize';

export function slugify(s: string): string {
  const slug = normalizeForSearch(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? slug : 'untitled';
}
