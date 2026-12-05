// Ranges are stored as "6–10 weeks" (en dash, from research). Shown in prose as "6 to 10 weeks".
export function formatRange(range: string): string {
  return range.replace(/\s*[–—]\s*/g, " to ");
}

// Computed hours (wait model) as the same human readings the stored ranges use:
// "30 min", "3 hours", "Same day", "4 days", "6 weeks", "3 months".
//   calendar (default): elapsed time; anything from 8 hours to a day reads "Same day".
//   effort: your own working time; hours up to 40, then working days of 8 hours.
type Kind = "calendar" | "effort";
type Reading = { n: number | null; unit: string; text: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function reading(h: number, kind: Kind): Reading {
  const hours = Math.max(0, h);
  if (hours < 1) {
    const m = Math.max(5, Math.round((hours * 60) / 5) * 5);
    if (m < 60) return { n: m, unit: "min", text: `${m} min` };
  }
  if (kind === "effort") {
    if (hours < 40.5) {
      const n = Math.max(1, Math.round(hours));
      return { n, unit: "hour", text: plural(n, "hour", "hours") };
    }
    const n = Math.round(hours / 8);
    return { n, unit: "working day", text: plural(n, "working day", "working days") };
  }
  if (hours < 7.5) {
    const n = Math.max(1, Math.round(hours));
    return { n, unit: "hour", text: plural(n, "hour", "hours") };
  }
  if (hours < 24) return { n: null, unit: "same day", text: "Same day" };
  if (hours < 24 * 13.5) {
    const n = Math.round(hours / 24);
    return { n, unit: "day", text: plural(n, "day", "days") };
  }
  if (hours < 24 * 7 * 12.5) {
    const n = Math.round(hours / 168);
    return { n, unit: "week", text: plural(n, "week", "weeks") };
  }
  const n = Math.round(hours / 720);
  return { n, unit: "month", text: plural(n, "month", "months") };
}

// One value ("6 weeks") or a range ({ min, max } -> "6 to 10 weeks", "Same day to 2 weeks").
export function formatHours(hours: number | { min: number; max: number }, kind: Kind = "calendar"): string {
  if (typeof hours === "number") return reading(hours, kind).text;
  const lo = reading(Math.min(hours.min, hours.max), kind);
  let hi = reading(Math.max(hours.min, hours.max), kind);
  if (lo.text === hi.text) return hi.text;
  // "Same day to 1 day" says nothing: count both ends in hours.
  if (lo.unit === "same day" && hi.unit === "day" && hi.n === 1) {
    return `${Math.round(Math.min(hours.min, hours.max))} to ${Math.round(Math.max(hours.min, hours.max))} hours`;
  }
  // "2 hours to same day" reads oddly: count the top of the range in hours instead.
  if (hi.unit === "same day") {
    const n = Math.round(Math.max(hours.min, hours.max));
    hi = { n, unit: "hour", text: plural(n, "hour", "hours") };
  }
  // Same unit: "3 to 5 days" (the plural follows the larger number).
  if (lo.unit === hi.unit && lo.n !== null && hi.n !== null) {
    return hi.unit === "min" ? `${lo.n} to ${hi.n} min` : `${lo.n} to ${hi.text}`;
  }
  return `${lo.text} to ${hi.text.charAt(0).toLowerCase()}${hi.text.slice(1)}`;
}
