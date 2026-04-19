import { httpFetch } from "../lib/http.js";
import type { SearchResult } from "../schemas.js";
import { buildQuery, searxTimeParam, type SearchFilters } from "../lib/filters.js";

const DEFAULT_INSTANCES = [
  "https://searx.be",
  "https://search.inetol.net",
  "https://priv.au",
  "https://searx.tiekoetter.com",
];

function getInstances(): string[] {
  const fromEnv = process.env.SEARXNG_INSTANCES?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return fromEnv && fromEnv.length > 0 ? fromEnv : DEFAULT_INSTANCES;
}

interface SearxResult {
  title?: string;
  url?: string;
  content?: string;
}

export async function searchSearxng(
  query: string,
  limit: number,
  filters: SearchFilters = {},
): Promise<SearchResult[]> {
  const instances = getInstances();
  const q = buildQuery(query, filters);

  const params: Record<string, string> = { q, format: "json", safesearch: "0" };
  const time = searxTimeParam(filters.timeRange);
  if (time) params.time_range = time;
  if (filters.language) params.language = filters.language;

  let lastError: unknown;

  for (const base of instances) {
    try {
      const url = `${base}/search?${new URLSearchParams(params).toString()}`;
      const { status, body } = await httpFetch(url, { timeoutMs: 10_000 });
      if (status !== 200) {
        lastError = new Error(`${base} status ${status}`);
        continue;
      }

      const data = JSON.parse(body) as { results?: SearxResult[] };
      const results = (data.results ?? [])
        .filter((r): r is Required<Pick<SearxResult, "url" | "title">> & SearxResult =>
          Boolean(r.url && r.title),
        )
        .slice(0, limit)
        .map<SearchResult>((r) => ({
          title: r.title!.trim(),
          url: r.url!,
          snippet: (r.content ?? "").trim(),
        }));

      if (results.length > 0) return results;
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(`All SearXNG instances failed. Last error: ${String(lastError)}`);
}
