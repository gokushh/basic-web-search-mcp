import { httpFetch } from "./http.js";

export interface FetchResult {
  status: number;
  html: string;
  finalUrl: string;
  renderedWith: "http" | "playwright";
}

/**
 * Smart fetcher:
 * 1. Tries plain HTTP (fast, covers 95% of the web).
 * 2. If the result looks like an empty SPA shell AND Playwright is available
 *    AND ENABLE_PLAYWRIGHT=true, renders with a headless browser.
 *
 * Enable Playwright with:
 *   ENABLE_PLAYWRIGHT=true
 * After install: npx playwright install chromium
 */
export async function smartFetch(url: string, timeoutMs = 20_000): Promise<FetchResult> {
  const plain = await httpFetch(url, { timeoutMs });

  if (plain.status >= 400) {
    throw new Error(`Fetch failed: HTTP ${plain.status}`);
  }

  const needsBrowser = isLikelySpaShell(plain.body);

  if (!needsBrowser || !isPlaywrightEnabled()) {
    return {
      status: plain.status,
      html: plain.body,
      finalUrl: plain.finalUrl,
      renderedWith: "http",
    };
  }

  try {
    const rendered = await renderWithPlaywright(url, timeoutMs);
    return { ...rendered, renderedWith: "playwright" };
  } catch (err) {
    // Fall back to the plain HTML we already have — better than nothing.
    process.stderr.write(
      `[web-search-mcp] playwright failed for ${url}: ${(err as Error).message}\n`,
    );
    return {
      status: plain.status,
      html: plain.body,
      finalUrl: plain.finalUrl,
      renderedWith: "http",
    };
  }
}

function isPlaywrightEnabled(): boolean {
  return process.env.ENABLE_PLAYWRIGHT === "true";
}

/**
 * Heuristic: a SPA shell typically has very little body text and lots of
 * script tags. We flag pages where:
 *   - body text is under 500 chars, OR
 *   - there are more <script> tags than <p> tags AND text is under 2000 chars
 */
export function isLikelySpaShell(html: string): boolean {
  // Extract body-ish text quickly without parsing the full DOM.
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyRaw = bodyMatch ? bodyMatch[1]! : html;

  const bodyText = bodyRaw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (bodyText.length < 500) return true;

  const scriptCount = (html.match(/<script\b/gi) ?? []).length;
  const pCount = (html.match(/<p\b/gi) ?? []).length;
  if (scriptCount > pCount && bodyText.length < 2000) return true;

  return false;
}

async function renderWithPlaywright(
  url: string,
  timeoutMs: number,
): Promise<{ status: number; html: string; finalUrl: string }> {
  // Dynamic import so missing optional dep doesn't break startup.
  const { chromium } = await import("playwright");

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    // Block heavy resources we don't need for text extraction.
    await page.route("**/*", (route) => {
      const type = route.request().resourceType();
      if (type === "image" || type === "media" || type === "font") {
        return route.abort();
      }
      return route.continue();
    });

    const response = await page.goto(url, {
      waitUntil: "networkidle",
      timeout: timeoutMs,
    });

    // Give late React/Vue renders a moment.
    await page.waitForTimeout(500);

    const html = await page.content();
    const finalUrl = page.url();
    const status = response?.status() ?? 200;

    return { status, html, finalUrl };
  } finally {
    await browser.close();
  }
}
