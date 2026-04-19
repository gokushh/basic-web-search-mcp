import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { smartFetch } from "./lib/fetcher.js";
import { htmlToMarkdown } from "./lib/markdown.js";
import { TTLCache } from "./lib/cache.js";

export type FetchFormat = "markdown" | "text";

export interface FetchedPage {
  url: string;
  finalUrl: string;
  title: string;
  byline: string | null;
  siteName: string | null;
  content: string;
  format: FetchFormat;
  excerpt: string;
  truncated: boolean;
  renderedWith: "http" | "playwright";
  links?: string[];
}

const cache = new TTLCache<FetchedPage>(1000 * 60 * 30);

export interface FetchOptions {
  url: string;
  maxChars: number;
  format?: FetchFormat;
  includeLinks?: boolean;
}

export async function fetchAndExtract(opts: FetchOptions): Promise<FetchedPage> {
  const format: FetchFormat = opts.format ?? "markdown";
  const cacheKey = `${format}::${opts.maxChars}::${opts.includeLinks ? "L" : ""}::${opts.url}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const { html, finalUrl, renderedWith } = await smartFetch(opts.url);

  const dom = new JSDOM(html, { url: finalUrl });
  const doc = dom.window.document;

  // Readability mutates the document it parses, so we clone first.
  // It also strips `class="language-*"` from <code> elements, which breaks
  // markdown language hints. We capture those from the original DOM and
  // re-inject them into Readability's output by matching textContent.
  const codeLanguageByText = indexCodeLanguages(doc);

  const article = new Readability(doc.cloneNode(true) as Document).parse();

  let content: string;
  if (format === "markdown") {
    const articleHtml = article?.content ?? doc.body?.innerHTML ?? html;
    const patchedHtml = reinjectCodeLanguages(articleHtml, codeLanguageByText, dom);
    content = htmlToMarkdown(patchedHtml);
  } else {
    content = (article?.textContent ?? fallbackText(dom)).trim();
  }

  const truncated = content.length > opts.maxChars;
  if (truncated) content = content.slice(0, opts.maxChars) + "\n\n…[truncated]";

  const links = opts.includeLinks ? extractLinks(doc, finalUrl) : undefined;

  const result: FetchedPage = {
    url: opts.url,
    finalUrl,
    title: article?.title?.trim() || doc.title || opts.url,
    byline: article?.byline ?? null,
    siteName: article?.siteName ?? null,
    content,
    format,
    excerpt: (article?.excerpt ?? "").trim(),
    truncated,
    renderedWith,
    ...(links ? { links } : {}),
  };

  cache.set(cacheKey, result);
  return result;
}

/**
 * Walk the original document, find every <code> that has a language class,
 * and index its trimmed textContent -> language. We'll use this to restore
 * classes that Readability strips away.
 */
function indexCodeLanguages(doc: Document): Map<string, string> {
  const out = new Map<string, string>();
  const codeElements = doc.querySelectorAll("code[class]");
  for (const el of Array.from(codeElements)) {
    const className = el.getAttribute("class") ?? "";
    const match = className.match(/(?:language-|lang-|hljs\s+language-)([\w+-]+)/);
    if (!match) continue;
    const lang = match[1]!;
    const text = (el.textContent ?? "").trim();
    if (text) out.set(text, lang);
  }
  return out;
}

/**
 * Parse `articleHtml`, find <code> elements whose text matches our index,
 * and re-apply their original language-* class. Returns the updated HTML.
 */
function reinjectCodeLanguages(
  articleHtml: string,
  langByText: Map<string, string>,
  dom: JSDOM,
): string {
  if (langByText.size === 0) return articleHtml;

  // Reuse the existing window so we don't pay for a second JSDOM instance.
  const container = dom.window.document.createElement("div");
  container.innerHTML = articleHtml;

  const codeElements = container.querySelectorAll("code");
  for (const el of Array.from(codeElements)) {
    const existingClass = el.getAttribute("class") ?? "";
    if (/language-|lang-/.test(existingClass)) continue; // already tagged
    const text = (el.textContent ?? "").trim();
    const lang = langByText.get(text);
    if (lang) {
      const newClass = existingClass ? `${existingClass} language-${lang}` : `language-${lang}`;
      el.setAttribute("class", newClass);
    }
  }

  return container.innerHTML;
}

function fallbackText(dom: JSDOM): string {
  const doc = dom.window.document;
  doc.querySelectorAll("script, style, noscript, iframe, nav, footer, header").forEach(
    (el) => el.remove(),
  );
  return (doc.body?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function extractLinks(doc: Document, baseUrl: string): string[] {
  const out = new Set<string>();
  const anchors = doc.querySelectorAll("a[href]");
  for (const a of Array.from(anchors)) {
    const href = a.getAttribute("href");
    if (!href) continue;
    try {
      const abs = new URL(href, baseUrl).toString();
      if (abs.startsWith("http")) out.add(abs);
    } catch {
      /* ignore */
    }
  }
  return Array.from(out);
}
