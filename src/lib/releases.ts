// Release notes: the one source for /releases, the footer version and `npm run check-version`.
// Only what changes for people using the site goes here. See docs/RELEASING.md.
// Keep this file free of "@/" imports: scripts/check-version.ts loads it directly with tsx.

export type ChangeKind = "new" | "improved" | "fixed";

export type Change = { kind: ChangeKind; text: string };

export type Release = {
  /** Semver, "major.minor.patch". */
  version: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  title: string;
  summary: string;
  changes: Change[];
};

// Newest first.
export const RELEASES: Release[] = [
  {
    version: "1.2.0",
    date: "2026-11-29",
    title: "Claude and safer research",
    summary: "You can now bring your own Claude key, and research, sign in and credits are safer and fairer.",
    changes: [
      { kind: "new", text: "You can now use your own Anthropic (Claude) key: Claude Opus 5.5 writes guides, drafts and review packs, Claude Haiku 5.5 does quick checks, and it all runs on your key for 0 credits." },
      { kind: "improved", text: "Guides the research agent writes for new apps are now reviewed before they appear in the guides library." },
      { kind: "improved", text: "Sign-in codes are now limited per email address to stop inbox flooding." },
      { kind: "fixed", text: "If your saved AI provider key can't be read for a moment, you're no longer charged credits and are asked to try again." },
      { kind: "fixed", text: "Credits held for an action that didn't finish are now returned automatically." },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-29",
    title: "OAuth Pilot",
    summary: "A relaunch under a new name, with a new design, accounts with free credits, and a clearer site to find your way around.",
    changes: [
      { kind: "new", text: "OAuth Guide is now OAuth Pilot, at oauthpilot.hrudvibandla.com, and old links take you to the new address." },
      { kind: "new", text: "A new design for the whole site, with light and dark mode that follows your system or your choice." },
      { kind: "new", text: "You can now press ⌘K, Ctrl K or / anywhere to jump straight to a guide." },
      { kind: "new", text: "You can now browse every provider in the guides library at /guides, ranked by how long approval really takes." },
      { kind: "new", text: "A new How it works page explains how permissions set your wait, who does each step and how claims are sourced." },
      { kind: "new", text: "A new agent page shows what the research agent reads, checks and drafts while you wait." },
      { kind: "new", text: "You can now create an account and sign in with a one-time email code or with Google." },
      { kind: "new", text: "New accounts get 5 free credits, and AI actions such as questions, drafts and research now use credits." },
      { kind: "new", text: "You can now add your own OpenAI or Groq key, and AI actions then run on your key for 0 credits." },
      { kind: "new", text: "A new account page shows your credits and your key, and lets you delete your account." },
      { kind: "new", text: "A new pricing page lists the Project pass and credit packs, and you can join the waitlist for either." },
      { kind: "new", text: "A privacy policy and terms of use are now published." },
      { kind: "new", text: "OAuth Pilot has a new brand mark across the site." },
      { kind: "improved", text: "Guide pages now show everything on one page, with a side list to jump between sections." },
      { kind: "improved", text: "Guide pages now keep a summary bar in view as you scroll, with both waits and a button to have AI do the paperwork." },
      { kind: "improved", text: "The setup checklist now animates as you tick steps and fills a progress ring as you go." },
      { kind: "improved", text: "You can now search a guide's troubleshooting list by pasting an error message." },
      { kind: "improved", text: "The live research screen now shows the agent's trail and its findings side by side as it works." },
      { kind: "improved", text: "The editor setup page now lets you switch between Claude Code, Cursor, VS Code, Claude and Slack, with prompts to copy." },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-20",
    title: "OAuth Guide",
    summary: "The first release: guides for getting your own OAuth app approved, with the evidence behind every claim.",
    changes: [
      { kind: "new", text: "Guides for 110+ OAuth providers, each with setup steps, review waits and known blockers." },
      { kind: "new", text: "Every guide gives two waits: how long until it works in development, and how long until any user can connect." },
      { kind: "new", text: "Every claim carries an evidence label and links to the official source behind it." },
      { kind: "new", text: "Setup steps are a checklist that says who does each step: you, the AI, or the provider's review." },
      { kind: "new", text: "You can ask the research agent to build a guide for any app that isn't in the library yet, and watch it work live." },
      { kind: "new", text: "An AI assistant on every guide answers your questions and drafts the setup text for you." },
      { kind: "new", text: "You can use the guides from Claude, Claude Code, Cursor and VS Code through the MCP server." },
      { kind: "new", text: "A Slack app answers with /oauth-guide and @mentions." },
      { kind: "new", text: "Short tips point out the main parts of a page on your first visit." },
    ],
  },
];

export type Semver = [major: number, minor: number, patch: number];

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseVersion(version: string): Semver {
  const m = SEMVER.exec(version);
  if (!m) throw new Error(`Not a version: "${version}"`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

const newestFirst = (list: readonly Release[]) => [...list].sort((a, b) => compareVersions(b.version, a.version));

export const LATEST: Release = newestFirst(RELEASES)[0];
export const CURRENT_VERSION: string = LATEST.version;

/** A minor release (x.y.0) and its patch releases (x.y.1, x.y.2, ...), newest first. */
export type MinorGroup = { release: Release; patches: Release[] };
/** A major line ("Version 1") and its minor releases, newest first. */
export type MajorGroup = { major: number; minors: MinorGroup[] };

// Groups releases major, then minor, then patch, newest first at every level. Every patch needs
// its x.y.0 release in the list, so each group has notes to show.
export function groupReleases(list: readonly Release[] = RELEASES): MajorGroup[] {
  const majors = new Map<number, Map<number, { release?: Release; patches: Release[] }>>();
  for (const r of newestFirst(list)) {
    const [major, minor, patch] = parseVersion(r.version);
    const minors = majors.get(major) ?? new Map();
    majors.set(major, minors);
    const group = minors.get(minor) ?? { patches: [] };
    minors.set(minor, group);
    if (patch === 0) group.release = r;
    else group.patches.push(r);
  }
  return [...majors].map(([major, minors]) => ({
    major,
    minors: [...minors].map(([minor, g]) => {
      if (!g.release) throw new Error(`Patch releases of ${major}.${minor} need a ${major}.${minor}.0 entry`);
      return { release: g.release, patches: g.patches };
    }),
  }));
}

/** The DOM id for a version's anchor, e.g. /releases#1.1.0. */
export const releaseId = (version: string) => version;
