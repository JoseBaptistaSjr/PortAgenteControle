/**
 * An identifier made from a name, for addresses people can read.
 *
 * `Obra Travessa Fictícia` becomes `obra-travessa-ficticia`: no accents, no
 * spaces, nothing a URL has to escape. The identifier is decided once, when
 * the record is created, and does not follow a later rename — an address that
 * changes breaks every link that was sent.
 */
export function slugOf(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'registro' : slug;
}

/** The slug, or the slug with a number when it is already taken. */
export function uniqueSlug(name: string, taken: ReadonlySet<string>): string {
  const base = slugOf(name);
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}
