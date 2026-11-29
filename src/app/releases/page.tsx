import type { Metadata } from "next";
import { CURRENT_VERSION, LATEST, groupReleases, releaseId, type ChangeKind, type Release } from "@/lib/releases";
import { OpenAnchor } from "./open-anchor";
import "./releases.css";

export const metadata: Metadata = {
  title: "Release notes",
  description: "What changed in OAuth Pilot, release by release: new features, improvements and fixes, newest first.",
  alternates: { canonical: "/releases" },
};

const KIND: Record<ChangeKind, { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-cool-soft text-cool" },
  improved: { label: "Improved", cls: "border border-line text-ink-2" },
  fixed: { label: "Fixed", cls: "bg-ok-soft text-ok" },
};
const ORDER: ChangeKind[] = ["new", "improved", "fixed"];

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" className="release-chevron shrink-0 text-muted">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Changes({ release }: { release: Release }) {
  const changes = [...release.changes].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return (
    <ul className="flex flex-col gap-3">
      {changes.map((c) => (
        <li key={c.text} className="grid grid-cols-1 items-baseline gap-1.5 sm:grid-cols-[5.75rem_minmax(0,1fr)] sm:gap-4">
          <span className={`justify-self-start rounded-[4px] px-2 py-0.5 text-sm font-medium whitespace-nowrap ${KIND[c.kind].cls}`}>{KIND[c.kind].label}</span>
          <span className="text-ink-2">{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

// One release as a collapsible row: version, title, date; opens to its summary and changes.
function ReleaseRow({ release, open, latest, level, children }: { release: Release; open: boolean; latest: boolean; level: "minor" | "patch"; children?: React.ReactNode }) {
  const Heading = level === "minor" ? "h3" : "h4";
  return (
    <details id={releaseId(release.version)} open={open} className="group scroll-mt-24">
      <summary className={`sweep flex items-center gap-3 sm:gap-5 ${level === "minor" ? "px-5 py-5 sm:px-6" : "px-4 py-4 sm:px-5"}`}>
        <Chevron />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className={`measured text-ink ${level === "minor" ? "text-lg" : "text-base"}`}>{release.version}</span>
          <Heading className={`tracking-normal ${level === "minor" ? "text-lg" : "text-base"}`}>{release.title}</Heading>
          {latest && <span className="rounded-[4px] border border-line-2 px-2 py-0.5 text-sm font-medium text-ink">Latest</span>}
        </span>
        <time dateTime={release.date} className="measured shrink-0 text-sm text-muted">
          {formatDate(release.date)}
        </time>
      </summary>
      <div className={level === "minor" ? "flex flex-col gap-6 px-5 pt-1 pb-7 sm:pl-[3.75rem] sm:pr-6" : "flex flex-col gap-5 px-4 pt-1 pb-6 sm:pl-[3.5rem] sm:pr-5"}>
        <p className="max-w-[64ch] text-ink-2">{release.summary}</p>
        <Changes release={release} />
        {children}
      </div>
    </details>
  );
}

export default function ReleasesPage() {
  const groups = groupReleases();
  const [latestMajor, latestMinor] = CURRENT_VERSION.split(".").map(Number);

  return (
    <main className="release-notes">
      <OpenAnchor />
      <section className="mx-auto flex max-w-[1360px] flex-col gap-6 px-5 pt-14 pb-14 sm:px-8 lg:pt-20">
        <h1 className="text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.04]">Release notes</h1>
        <p className="max-w-[56ch] text-xl leading-normal text-ink-2">What changed for you in OAuth Pilot, release by release. Newest first.</p>
        <p className="text-muted">
          Current version <span className="measured text-ink">v{CURRENT_VERSION}</span>, released{" "}
          <time dateTime={LATEST.date} className="measured text-ink-2">
            {formatDate(LATEST.date)}
          </time>
        </p>
      </section>

      <div className="mx-auto flex max-w-[1360px] flex-col gap-10 px-5 pb-32 sm:px-8">
        {groups.map((g) => {
          const isLatestMajor = g.major === latestMajor;
          const first = g.minors.at(-1)!.release.version;
          const last = g.minors[0].patches[0]?.version ?? g.minors[0].release.version;
          return (
            <details key={g.major} id={`v${g.major}`} open={isLatestMajor} className="max-w-[960px] scroll-mt-24">
              <summary className="flex items-center gap-3 py-3">
                <Chevron />
                <h2 className="text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.1]">Version {g.major}</h2>
                <span className="measured ml-auto text-sm text-muted">{first === last ? first : `${first} to ${last}`}</span>
              </summary>
              <div className="panels mt-4">
                {g.minors.map((m) => {
                  const [, minor] = m.release.version.split(".").map(Number);
                  const isLatestMinor = isLatestMajor && minor === latestMinor;
                  return (
                    <ReleaseRow key={m.release.version} release={m.release} level="minor" open={isLatestMinor} latest={m.release.version === CURRENT_VERSION}>
                      {m.patches.length > 0 && (
                        <div className="flex flex-col gap-3">
                          <p className="text-sm font-medium text-ink">Patches</p>
                          <div className="panels">
                            {m.patches.map((p) => (
                              <ReleaseRow key={p.version} release={p} level="patch" open={p.version === CURRENT_VERSION} latest={p.version === CURRENT_VERSION} />
                            ))}
                          </div>
                        </div>
                      )}
                    </ReleaseRow>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </main>
  );
}
