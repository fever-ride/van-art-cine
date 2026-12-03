import Link from 'next/link';

export interface BreadcrumbItem {
  label: string;
  /** Relative path, e.g. "/" or "/films/42". Always present, even for the
   * last (current-page) item, so the same array also feeds the absolute
   * URLs `buildBreadcrumbSchema` needs in `structuredData.tsx` — one source
   * array for both the visible trail and the JSON-LD, so they can't drift. */
  href: string;
}

/** Small "Now Playing › Film Title" trail rendered above a page's `<h1>`.
 * The last item is never a link (it's the current page); earlier items
 * always are. Caller controls color via `className` since this renders on
 * both the dark film hero and light hub pages. */
export default function Breadcrumbs({
  items,
  className = '',
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={item.href} className="flex items-center gap-1.5">
              {i > 0 && (
                <span aria-hidden="true" className="opacity-60">
                  ›
                </span>
              )}
              {isLast ? (
                <span aria-current="page">{item.label}</span>
              ) : (
                <Link href={item.href} className="underline-offset-2 hover:underline">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
