import type { Metadata } from "next";
import { RunView } from "@/components/agent-run/run-view";
import { providerNames } from "@/components/agent-run/providers";

export const metadata: Metadata = {
  title: "Agent run",
  robots: { index: false },
};

const NAMES = providerNames();

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RunView key={id} id={id} providerNames={NAMES} />;
}
