// Review a live, agent-written guide. New guides are saved "pending": they open for whoever has the
// link, with a warning, and stay out of /guides, the sitemap, MCP search and Slack until approved.
//
//   npx tsx scripts/review-guide.ts <slug> approve   lists it everywhere
//   npx tsx scripts/review-guide.ts <slug> reject    deletes it (the name can then be researched again)
//
// Uses DATABASE_URL (the owner role): the app's runtime role can't delete rows. Reads .env.local if present.
import { existsSync } from "node:fs";
import { deleteGeneratedGuide, setGuideReview } from "../src/lib/db";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const [slug, action] = process.argv.slice(2);
  if (!slug || !/^[a-z0-9-]{1,60}$/.test(slug) || (action !== "approve" && action !== "reject")) {
    console.error("Usage: npx tsx scripts/review-guide.ts <slug> approve|reject");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const ok = action === "approve" ? await setGuideReview(slug, "approved", url) : await deleteGeneratedGuide(slug, url);
  console.log(ok ? `${action === "approve" ? "Approved" : "Rejected and deleted"} ${slug}` : `No generated guide called ${slug}`);
  if (ok && action === "approve") console.log("The /guides list refreshes within a minute.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
