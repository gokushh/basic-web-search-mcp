export type TimeRange = "day" | "week" | "month" | "year" | "any";

export interface SearchFilters {
  site?: string; // e.g. "github.com" or "docs.python.org"
  timeRange?: TimeRange;
  language?: string; // BCP-47 like "pt-BR"
}

/**
 * Build the final search query string. We rely on the universal `site:`
 * operator (all engines support it) and engine-specific params for time/lang.
 */
export function buildQuery(query: string, filters: SearchFilters = {}): string {
  if (!filters.site) return query;
  // Avoid duplicating site: if the user already included it.
  if (/\bsite:/i.test(query)) return query;
  return `${query} site:${filters.site}`;
}

export function ddgTimeParam(range?: TimeRange): string | null {
  switch (range) {
    case "day": return "d";
    case "week": return "w";
    case "month": return "m";
    case "year": return "y";
    default: return null;
  }
}

export function braveTimeParam(range?: TimeRange): string | null {
  switch (range) {
    case "day": return "pd";
    case "week": return "pw";
    case "month": return "pm";
    case "year": return "py";
    default: return null;
  }
}

export function searxTimeParam(range?: TimeRange): string | null {
  switch (range) {
    case "day": return "day";
    case "week": return "week";
    case "month": return "month";
    case "year": return "year";
    default: return null;
  }
}
