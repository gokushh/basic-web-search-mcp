import { runSearch } from "./search.js";
import { fetchAndExtract } from "./fetch.js";
import type { SearchResult } from "./schemas.js";
import type { SearchFilters } from "./lib/filters.js";
import { canonicalUrl } from "./search.js";

export interface DeepResearchPage {
  title: string;
  url: string;
  finalUrl: string;
  snippet: string;
  content: string;
  excerpt: string;
  siteName: string | null;
  byline: string | null;
  truncated: boolean;
  matchedQuery: string;
}

export interface DeepResearchFailure {
  url: string;
  title: string;
  error: string;
  matchedQuery: string;
}

export interface DeepResearchOutcome {
  queries: string[];
  provider: string;
  pages: DeepResearchPage[];
  failures: DeepResearchFailure[];
  tookMs: number;
}

export interface DeepResearchOptions {
  queries: string[];
  resultsPerQuery: number;
  maxCharsPerPage: number;
  concurrency: number;
  filters?: SearchFilters;
}

export async function runDeepResearch(
  opts: DeepResearchOptions,
): Promise<DeepResearchOutcome> {
  const startedAt = Date.now();

  // 1. Run all searches in parallel.
  const searchResults = await Promise.all(
    opts.queries.map(async (q) => {
      try {
        const outcome = await runSearch(q, opts.resultsPerQuery, opts.filters ?? {});
        return { query: q, ...outcome };
      } catch (err) {
        return { query: q, provider: "error", results: [] as SearchResult[], error: (err as Error).message };
      }
    }),
  );

  // 2. Merge & dedupe by URL across queries, keeping track of which query found each URL.
  const seen = new Map<string, { result: SearchResult; matchedQuery: string }>();
  let providerUsed = "unknown";

  for (const batch of searchResults) {
    if (batch.provider !== "error") providerUsed = batch.provider;
    for (const r of batch.results) {
      const key = canonicalUrl(r.url);
      if (!seen.has(key)) seen.set(key, { result: r, matchedQuery: batch.query });
    }
  }

  const toFetch = Array.from(seen.values());

  // 3. Fetch all uniquely-seen URLs in parallel with a concurrency pool.
  const fetched = await mapWithConcurrency(
    toFetch,
    opts.concurrency,
    async ({ result, matchedQuery }) => {
      try {
        const page = await fetchAndExtract({
          url: result.url,
          maxChars: opts.maxCharsPerPage,
          format: "markdown",
        });
        return {
          ok: true as const,
          page: {
            title: page.title || result.title,
            url: result.url,
            finalUrl: page.finalUrl,
            snippet: result.snippet,
            content: page.content,
            excerpt: page.excerpt,
            siteName: page.siteName,
            byline: page.byline,
            truncated: page.truncated,
            matchedQuery,
          } satisfies DeepResearchPage,
        };
      } catch (err) {
        return {
          ok: false as const,
          failure: {
            url: result.url,
            title: result.title,
            error: (err as Error).message,
            matchedQuery,
          } satisfies DeepResearchFailure,
        };
      }
    },
  );

  const pages: DeepResearchPage[] = [];
  const failures: DeepResearchFailure[] = [];
  for (const entry of fetched) {
    if (entry.ok) pages.push(entry.page);
    else failures.push(entry.failure);
  }

  return {
    queries: opts.queries,
    provider: providerUsed,
    pages,
    failures,
    tookMs: Date.now() - startedAt,
  };
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;

  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (true) {
        const i = cursor++;
        if (i >= items.length) return;
        out[i] = await worker(items[i]!);
      }
    },
  );

  await Promise.all(runners);
  return out;
}
