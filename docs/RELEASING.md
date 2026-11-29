# Releasing

OAuth Pilot has one version number. It lives in `package.json` and must match the newest entry in
`src/lib/releases.ts`, which is also what `/releases` and the footer version show.

## Versioning policy

- **1.0.0** was the original OAuth Guide, the first public launch (20 Oct 2026).
- **1.1.0** is the OAuth Pilot relaunch (29 Nov 2026).
- **Patch** (1.1.0 to 1.1.1): bug fixes.
- **Minor** (1.1.0 to 1.2.0): major updates.
- **Major** (1.x to 2.0.0): big new features or overhauls.

A bump only happens for a change people using the site can notice.

## What goes in a release note

Release notes capture only what changes for users. Leave out backend work, infrastructure,
refactors, dependency bumps, migrations, environment variables and internal tooling. A PR that is
only those gets no version bump and no note.

Each change is:

- one short sentence in plain language, with a user-facing verb ("You can now...", "Guides now...");
- tagged `new`, `improved` or `fixed`;
- something that is actually live, checked against the code;
- free of em and en dashes (owner style; `check-version` rejects them).

## How the page shows them

`/releases` groups releases by major line ("Version 1"), then each minor release (1.0.0, 1.1.0),
then that minor's patch releases (1.1.1, 1.1.2) inside it. Newest first. The latest release is open
by default and older ones are collapsed. Each version has an anchor, such as `/releases#1.1.0`.
Every patch needs its `x.y.0` entry in the list.

## Checklist for each user-facing PR

1. Pick the bump: patch for a fix, minor for a major update, major for an overhaul.
2. Set `version` in `package.json`.
3. Add an entry at the top of `RELEASES` in `src/lib/releases.ts` with the same `version`, today's
   ISO `date`, a short `title`, a one-sentence `summary` and its `changes`. If several user-facing
   PRs land in one release, add to that release's entry instead of opening a new one.
4. Run `npm run check-version`. It fails if the two versions differ, the list is out of order, a
   date is malformed, a patch has no `x.y.0` entry or the copy has a dash.
5. Open `/releases` and read the note as a user would.
