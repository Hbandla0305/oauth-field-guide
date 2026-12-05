import type { Metadata } from "next";
import { ArtifactReader } from "@/components/agent-run/artifact-reader";

export const metadata: Metadata = {
  title: "Drafted document",
  robots: { index: false },
};

export default async function ArtifactPage({ params }: { params: Promise<{ id: string; artifactId: string }> }) {
  const { id, artifactId } = await params;
  return <ArtifactReader runId={id} artifactId={artifactId} />;
}
