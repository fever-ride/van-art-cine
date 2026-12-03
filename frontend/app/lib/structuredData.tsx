/**
 * Shared schema.org JSON-LD builders for pages that list films (the
 * homepage's "Now Playing" list, the "Top Rated" hub page, and any future
 * one). Kept separate from any single page so the same `Movie` shape isn't
 * redefined per caller. See `frontend/app/films/[id]/page.tsx` for the
 * fuller per-film Movie + ScreeningEvent schema this is a lighter version
 * of — a list entry doesn't need everything a film's own page does.
 */
const SITE_URL = 'https://www.cinephilesvan.com';

/** The film fields a list entry's `Movie` schema needs — satisfied
 * structurally by both `Screening` (a row-per-showtime shape, Table view)
 * and `FilmListItem` (a row-per-film shape, Film view), so the same builder
 * works for either without converting one into the other. */
export interface MovieEntitySource {
  film_id: number;
  title: string;
  poster_url?: string | null;
  year?: number | null;
  description?: string | null;
  directors?: string | null;
  genre?: string | null;
  imdb_url?: string | null;
  imdb_rating?: number | null;
  imdb_votes?: number | null;
}

/** A lightweight `Movie` entity for one film. Not a bare name/url pair —
 * includes director, genre, and rating when present, so a list entry says
 * what film it actually is. */
export function buildMovieEntity(s: MovieEntitySource) {
  const ratingNum = s.imdb_rating ? Number(s.imdb_rating) : null;
  const directors = s.directors
    ? s.directors.split(',').map((name) => name.trim()).filter(Boolean)
    : [];

  return {
    '@type': 'Movie',
    name: s.title,
    url: `${SITE_URL}/films/${s.film_id}`,
    ...(s.poster_url && { image: s.poster_url }),
    ...(s.year && { dateCreated: String(s.year) }),
    ...(s.description && { description: s.description }),
    ...(directors.length && {
      director: directors.map((name) => ({ '@type': 'Person', name })),
    }),
    ...(s.genre && { genre: s.genre }),
    ...(s.imdb_url && { sameAs: s.imdb_url }),
    ...(ratingNum &&
      !isNaN(ratingNum) && {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: ratingNum,
          bestRating: 10,
          worstRating: 0,
          ...(s.imdb_votes && { ratingCount: s.imdb_votes }),
        },
      }),
  };
}

/** `ItemList` wrapping one `buildMovieEntity` per film, in the given order —
 * callers decide ordering/dedup (e.g. by film_id, by rating) before this. */
export function buildItemListSchema(films: MovieEntitySource[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: films.map((s, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: buildMovieEntity(s),
    })),
  };
}

/** Escapes `<` to its unicode escape so a JSON-LD blob can't break out of its
 * `<script>` tag — e.g. a scraped title/description that happens to contain
 * a literal `</script>` sequence would otherwise close the tag early and
 * corrupt the rest of the page. `<` round-trips through `JSON.parse`/
 * schema consumers exactly as `<`, so this changes nothing about how the
 * structured data itself is read. Use this instead of a bare
 * `JSON.stringify` wherever a schema object is injected via
 * `dangerouslySetInnerHTML`. */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** Renders a `buildItemListSchema` result as a `<script type="application/ld+json">`
 * tag, or nothing for an empty list (an empty ItemList is not useful structured data). */
export function ItemListStructuredData({ films }: { films: MovieEntitySource[] }) {
  if (films.length === 0) return null;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(buildItemListSchema(films)) }}
    />
  );
}

/** Matches `components/Breadcrumbs.tsx`'s `BreadcrumbItem` — a page passes
 * the same array to both, so the visible trail and this JSON-LD can't
 * drift out of sync. `href` is relative (e.g. "/films/42"); this resolves
 * it against `SITE_URL` since schema.org item URLs must be absolute. */
export function buildBreadcrumbSchema(items: { label: string; href: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.label,
      item: `${SITE_URL}${item.href}`,
    })),
  };
}

export function BreadcrumbStructuredData({ items }: { items: { label: string; href: string }[] }) {
  if (items.length === 0) return null;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(buildBreadcrumbSchema(items)) }}
    />
  );
}
