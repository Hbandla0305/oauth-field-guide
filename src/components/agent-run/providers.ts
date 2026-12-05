import { LIBRARY } from "@/lib/guides";

// The library's providers for the picker and for naming a run's guide. Server only: the pages pass
// the slim list down, so the full guides never reach the browser.
export function providerOptions(): { slug: string; name: string }[] {
  return LIBRARY.map((g) => ({ slug: g.app.slug, name: g.app.name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function providerNames(): Record<string, string> {
  return Object.fromEntries(LIBRARY.map((g) => [g.app.slug, g.app.name]));
}
