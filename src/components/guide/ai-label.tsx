import { TextShimmer } from "../ui/text-shimmer";

// A button label that swaps to a shimmering "Drafting…" while the assistant works on that task.
// Both labels share one grid cell, so the button keeps its width and nothing around it moves.
export function AiLabel({ drafting, children }: { drafting: boolean; children: string }) {
  return (
    <span className="inline-grid">
      <span className={`col-start-1 row-start-1 ${drafting ? "invisible" : ""}`}>{children}</span>
      {drafting && <TextShimmer className="col-start-1 row-start-1 text-center">Drafting…</TextShimmer>}
    </span>
  );
}
