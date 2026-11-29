import type { Metadata } from "next";
import { Suspense } from "react";
import { GenerateRun } from "./generate-run";

export const metadata: Metadata = { title: "Generating guide" };

export default function GeneratePage() {
  return (
    <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
      <Suspense>
        <GenerateRun />
      </Suspense>
    </main>
  );
}
