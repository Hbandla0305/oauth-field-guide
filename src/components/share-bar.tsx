"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "./ui/copy-button";

// Compact sizing for the shared CopyButton (`.btn` is unlayered CSS, so these need `!`).
export const SMALL_BTN = "!min-h-9 !px-3 !text-sm";

export function ShareBar({ markdown, filename }: { markdown: string; filename: string }) {
  // The address as the reader sees it (with any #section), read once the page is in the browser.
  const [href, setHref] = useState("");
  useEffect(() => setHref(window.location.href.split("#")[0]), []);

  function download() {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <CopyButton text={href} label="Copy link" className={SMALL_BTN} />
      <CopyButton text={markdown} label="Copy as Markdown" className={SMALL_BTN} />
      <button type="button" className={`btn ${SMALL_BTN}`} onClick={download}>
        Download .md
      </button>
    </div>
  );
}
