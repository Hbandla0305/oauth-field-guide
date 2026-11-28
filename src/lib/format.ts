// Ranges are stored as "6–10 weeks" (en dash, from research). Shown in prose as "6 to 10 weeks".
export function formatRange(range: string): string {
  return range.replace(/\s*[–—]\s*/g, " to ");
}
