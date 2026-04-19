import { TTLCache } from "./lib/cache.js";
import { searchDuckDuckGo } from "./providers/duckduckgo.js";
import { searchSearxng } from "./providers/searxng.js";
import { searchBrave } from "./providers/brave.js";
import type { SearchResult } from "./schemas.js";
import type { SearchFilters } from "./lib/filters.js";

type Provider = {
  name: string;
  run: (q: string, n: number, f: SearchFilters) => Promise<SearchResult[]>;
};

const PROVIDERS: Provider[] = [
  { name: "duckduckgo", run: searchDuckDuckGo },
  { name: "searxng", run: searchSearxng },
  { name: "brave", run: searchBrave },
];

const cache = new TTLCache<SearchResult[]>(1000 * 60 * 10);

export interface SearchOutcome {
  provider: string;
  results: SearchResult[];
}

export async function runSearch(
  query: string,
  limit: number,
  filters: SearchFilters = {},
): Promise<SearchOutcome> {
  const cacheKey = `${limit}::${JSON.stringify(filters)}::${query.toLowerCase().trim()}`;
  const cached = cache.get(cacheKey);
  if (cached) return { provider: "cache", results: cached };

  const errors: string[] = [];
  for (const provider of PROVIDERS) {
    try {
      const raw = await provider.run(query, limit, filters);
      const results = dedupe(raw).slice(0, limit);
      if (results.length > 0) {
        cache.set(cacheKey, results);
        return { provider: provider.name, results };
      }
      errors.push(`${provider.name}: empty`);
    } catch (err) {
      errors.push(`${provider.name}: ${(err as Error).message}`);
    }
  }

  throw new Error(`All search providers failed.\n${errors.join("\n")}`);
}

function dedupe(results: SearchResult[]): SearchResult[] {
  const seen = new Set<string>();
  const out: SearchResult[] = [];
  for (const r of results) {
    const key = canonicalUrl(r.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const p of Array.from(u.searchParams.keys())) {
      if (p.startsWith("utm_") || p === "ref" || p === "source") {
        u.searchParams.delete(p);
      }
    }
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}
