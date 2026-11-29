import Link from "next/link";
import type { Guide } from "@/lib/guide-schema";
import { LIBRARY } from "@/lib/guides";
import { formatRange } from "@/lib/format";
import { relatedGuides, shortName } from "@/lib/seo";

// Server-rendered internal links to other library guides, same category first.
export function RelatedProviders({ guide }: { guide: Guide }) {
  const related = relatedGuides(guide, LIBRARY);
  if (!related.length) return null;
  return (
    <section aria-labelledby="related-title" className="mt-24">
      <h2 id="related-title" className="text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.08]">
        Related providers
      </h2>
      <ul className="panels mt-8 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {related.map((g) => (
          <li key={g.app.slug}>
            <Link href={`/guides/${g.app.slug}`} className="flex h-full flex-col gap-1.5 px-6 py-5 hover:bg-faint">
              <span className="font-medium">{shortName(g.app.name)}</span>
              <span className="text-sm text-muted">
                Any user can connect: <span className="measured text-ink-2">{formatRange(g.verdict.timeToProd.range)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
