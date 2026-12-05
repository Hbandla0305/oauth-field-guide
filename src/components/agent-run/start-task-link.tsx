"use client";

import Link from "next/link";
import { useSignedIn } from "./parts";

// The agent page's way in for people who are already signed in. Renders nothing otherwise.
export function StartTaskLink({ className }: { className?: string }) {
  if (useSignedIn() !== "in") return null;
  return (
    <Link href="/agent/runs" className={className ?? "btn"}>
      Start a task
    </Link>
  );
}
