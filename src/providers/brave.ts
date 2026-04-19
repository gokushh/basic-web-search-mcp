import { JSDOM } from "jsdom";
import { httpFetch } from "../lib/http.js";
import type { SearchResult } from "../schemas.js";
import { buildQuery, braveTimeParam, type SearchFilters } from "../lib/filters.js";

export async function searchBrave(
  query: string,
  limit: number,
  filters: SearchFilters = {},
): Promise<SearchResult[]> {
  const q = buildQuery(query, filters);
  const params: Record<string, string> = { q, source: "web" };

  const freshness = braveTimeParam(filters.timeRange);
  if (freshness) params.freshness = freshness;

  const url = `https://search.brave.com/search?${new URLSearchParams(params).toString()}`;

  const { status, body: html } = await httpFetch(url, {
    headers: { Referer: "https://search.brave.com/" },
  });

  if (status !== 200) throw new Error(`Brave HTML status ${status}`);

  const dom = new JSDOM(html);
  const nodes = dom.window.document.querySelectorAll("div.snippet[data-type='web']");
  const out: SearchResult[] = [];

  for (const node of Array.from(nodes)) {
    if (out.length >= limit) break;
    const anchor = node.querySelector("a.heading-serpresult") ?? node.querySelector("a");
    const titleEl = node.querySelector(".title");
    const snippetEl = node.querySelector(".snippet-description");
    if (!anchor) continue;

    const href = anchor.getAttribute("href");
    if (!href) continue;

    out.push({
      title: (titleEl?.textContent ?? anchor.textContent ?? "").trim(),
      url: href,
      snippet: (snippetEl?.textContent ?? "").trim(),
    });
  }
  return out;
}
