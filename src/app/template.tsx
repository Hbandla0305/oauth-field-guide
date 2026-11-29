"use client";

import { useEffect, useState } from "react";
import { RevealObserver } from "@/components/ui/reveal";

// Set after the first page hydrates. The first load gets no transition (it would only delay the
// largest paint); every client-side navigation after that fades and lifts in (globals.css).
let hydrated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const [enter] = useState(() => hydrated);
  useEffect(() => {
    hydrated = true;
  }, []);
  return (
    <div className={enter ? "page-enter" : undefined}>
      {children}
      <RevealObserver />
    </div>
  );
}
