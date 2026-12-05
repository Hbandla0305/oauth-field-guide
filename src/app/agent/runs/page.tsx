import type { Metadata } from "next";
import { RunsHome } from "@/components/agent-run/runs-home";
import { providerOptions } from "@/components/agent-run/providers";

export const metadata: Metadata = {
  title: "Your agent runs",
  robots: { index: false },
  alternates: { canonical: "/agent/runs" },
};

const PROVIDERS = providerOptions();

// The session and runs are read in the browser. `?slug=` picks a provider and `?task=` fills the
// task box (from "Start again with this task").
export default async function RunsPage({ searchParams }: { searchParams: Promise<{ slug?: string | string[]; task?: string | string[] }> }) {
  const q = await searchParams;
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  return <RunsHome providers={PROVIDERS} initialSlug={one(q.slug)} initialTask={one(q.task)?.slice(0, 2000)} />;
}
