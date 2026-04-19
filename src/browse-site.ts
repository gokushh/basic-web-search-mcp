import { fetchAndExtract } from "./fetch.js";
import { httpFetch } from "./lib/http.js";
import { canonicalUrl } from "./search.js";
import { parseRobotsForUserAgent, isDisallowedByRobots } from "./lib/robots.js";

export interface BrowseSitePage {
  url: string;
  title: string;
  excerpt: string;
  content: string;
  depth: number;
  truncated: boolean;
}

export interface BrowseSiteOutcome {
  startUrl: string;
  domain: string;
  pagesVisited: number;
  pages: BrowseSitePage[];
  skipped: { url: string; reason: string }[];
  tookMs: number;
}

export interface BrowseSiteOptions {
  startUrl: string;
  maxPages: number;
  maxDepth: number;
  maxCharsPerPage: number;
  pathPrefix?: string; // e.g. "/docs" — only follow links under this path
  concurrency: number;
}

interface QueueItem {
  url: string;
  depth: number;
}

export async function runBrowseSite(
  opts: BrowseSiteOptions,
): Promise<BrowseSiteOutcome> {
  const startedAt = Date.now();
  const origin = new URL(opts.startUrl);
  const domain = origin.hostname;

  const disallowedPrefixes = await loadRobotsDisallow(origin.origin);

  const visited = new Set<string>();
  const queue: QueueItem[] = [{ url: opts.startUrl, depth: 0 }];
  const pages: BrowseSitePage[] = [];
  const skipped: { url: string; reason: string }[] = [];

  while (queue.length > 0 && pages.length < opts.maxPages) {
    // Take a batch up to concurrency size.
    const batch = queue.splice(0, opts.concurrency);

    const results = await Promise.all(
      batch.map(async (item): Promise<{ item: QueueItem; result: "ok" | "skipped"; page?: BrowseSitePage; reason?: string; links?: string[] }> => {
        const key = canonicalUrl(item.url);
        if (visited.has(key)) return { item, result: "skipped", reason: "already visited" };
        visited.add(key);

        if (isDisallowedByRobots(item.url, disallowedPrefixes)) {
          return { item, result: "skipped", reason: "robots.txt disallow" };
        }

        try {
          const page = await fetchAndExtract({
            url: item.url,
            maxChars: opts.maxCharsPerPage,
            format: "markdown",
            includeLinks: item.depth < opts.maxDepth,
          });
          return {
            item,
            result: "ok",
            page: {
              url: item.url,
              title: page.title,
              excerpt: page.excerpt,
              content: page.content,
              depth: item.depth,
              truncated: page.truncated,
            },
            links: page.links,
          };
        } catch (err) {
          return { item, result: "skipped", reason: (err as Error).message };
        }
      }),
    );

    for (const r of results) {
      if (pages.length >= opts.maxPages) break;

      if (r.result === "ok" && r.page) {
        pages.push(r.page);

        // Enqueue links if under depth limit.
        if (r.item.depth < opts.maxDepth && r.links) {
          for (const link of r.links) {
            if (shouldFollow(link, domain, opts.pathPrefix, visited)) {
              queue.push({ url: link, depth: r.item.depth + 1 });
            }
          }
        }
      } else if (r.reason) {
        skipped.push({ url: r.item.url, reason: r.reason });
      }
    }
  }

  return {
    startUrl: opts.startUrl,
    domain,
    pagesVisited: pages.length,
    pages,
    skipped,
    tookMs: Date.now() - startedAt,
  };
}

function shouldFollow(
  link: string,
  domain: string,
  pathPrefix: string | undefined,
  visited: Set<string>,
): boolean {
  try {
    const u = new URL(link);
    if (u.hostname !== domain) return false;
    if (pathPrefix && !u.pathname.startsWith(pathPrefix)) return false;
    // Skip common non-article paths.
    if (/\.(pdf|zip|tar|gz|png|jpg|jpeg|gif|svg|mp4|mp3|woff2?)$/i.test(u.pathname)) {
      return false;
    }
    if (visited.has(canonicalUrl(link))) return false;
    return true;
  } catch {
    return false;
  }
}

async function loadRobotsDisallow(origin: string): Promise<string[]> {
  try {
    const { status, body } = await httpFetch(`${origin}/robots.txt`, {
      timeoutMs: 5_000,
    });
    if (status !== 200) return [];
    return parseRobotsForUserAgent(body, "*");
  } catch {
    return [];
  }
}
