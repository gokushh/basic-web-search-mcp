import { JSDOM } from "jsdom";
import { httpFetch } from "../lib/http.js";
import type { SearchResult } from "../schemas.js";
import { buildQuery, ddgTimeParam, type SearchFilters } from "../lib/filters.js";

export async function searchDuckDuckGo(
  query: string,
  limit: number,
  filters: SearchFilters = {},
): Promise<SearchResult[]> {
  const q = buildQuery(query, filters);

  const params: Record<string, string> = {
    q,
    kl: filters.language ? toDdgLocale(filters.language) : "wt-wt",
  };
  const df = ddgTimeParam(filters.timeRange);
  if (df) params.df = df;

  const body = new URLSearchParams(params).toString();

  const { status, body: html } = await httpFetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: "https://html.duckduckgo.com/",
    },
    body,
  });

  if (status !== 200) throw new Error(`DuckDuckGo HTML status ${status}`);

  const dom = new JSDOM(html);
  const nodes = dom.window.document.querySelectorAll("div.result");
  const out: SearchResult[] = [];

  for (const node of Array.from(nodes)) {
    if (out.length >= limit) break;
    const titleEl = node.querySelector("a.result__a");
    const snippetEl = node.querySelector(".result__snippet");
    if (!titleEl) continue;

    const rawHref = titleEl.getAttribute("href") ?? "";
    const url = normalizeDdgUrl(rawHref);
    if (!url) continue;

    out.push({
      title: (titleEl.textContent ?? "").trim(),
      url,
      snippet: (snippetEl?.textContent ?? "").trim(),
    });
  }
  return out;
}

function normalizeDdgUrl(href: string): string | null {
  if (!href) return null;
  try {
    const abs = href.startsWith("//") ? `https:${href}` : href;
    const u = new URL(abs);
    const uddg = u.searchParams.get("uddg");
    if (uddg) {
      const decoded = decodeURIComponent(uddg);
      return isHttpUrl(decoded) ? decoded : null;
    }
    return isHttpUrl(u.toString()) ? u.toString() : null;
  } catch {
    return null;
  }
}

function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function toDdgLocale(bcp47: string): string {
  const map: Record<string, string> = {
    "pt-BR": "br-pt",
    "pt-PT": "pt-pt",
    "en-US": "us-en",
    "en-GB": "uk-en",
    "es-ES": "es-es",
    "fr-FR": "fr-fr",
    "de-DE": "de-de",
  };
  return map[bcp47] ?? "wt-wt";
}
