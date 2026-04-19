import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "../setup.js";
import { runSearch } from "../../src/search.js";
import { DDG_HTML_OK, BRAVE_HTML_OK, SEARXNG_JSON_OK } from "../fixtures/search-html.js";

// Each test needs a fresh query to avoid hitting the module-level cache.
let queryCounter = 0;
function nextQuery(): string {
  return `test-query-${++queryCounter}-${Date.now()}`;
}

describe("runSearch fallback chain", () => {
  beforeEach(() => {
    queryCounter++;
  });

  it("uses DuckDuckGo when it works (first in chain)", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => HttpResponse.text(DDG_HTML_OK)),
    );

    const { provider, results } = await runSearch(nextQuery(), 5);
    expect(provider).toBe("duckduckgo");
    expect(results.length).toBeGreaterThan(0);
  });

  it("falls back to SearXNG when DDG fails", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text("", { status: 503 }),
      ),
      http.get("https://searx.be/search", () => HttpResponse.text(SEARXNG_JSON_OK)),
    );

    const { provider, results } = await runSearch(nextQuery(), 5);
    expect(provider).toBe("searxng");
    expect(results.length).toBeGreaterThan(0);
  });

  it("falls back to Brave when DDG and SearXNG both fail", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text("", { status: 503 }),
      ),
      http.get(/searx|priv\.au|tiekoetter/, () =>
        HttpResponse.text("", { status: 500 }),
      ),
      http.get("https://search.brave.com/search", () => HttpResponse.text(BRAVE_HTML_OK)),
    );

    const { provider, results } = await runSearch(nextQuery(), 5);
    expect(provider).toBe("brave");
    expect(results.length).toBeGreaterThan(0);
  });

  it("throws a clear error when ALL providers fail", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text("", { status: 500 }),
      ),
      http.get(/searx|priv\.au|tiekoetter/, () =>
        HttpResponse.text("", { status: 500 }),
      ),
      http.get("https://search.brave.com/search", () =>
        HttpResponse.text("", { status: 500 }),
      ),
    );

    await expect(runSearch(nextQuery(), 5)).rejects.toThrow(/providers failed/);
  });

  it("skips providers that return empty results", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text("<html><body></body></html>"),
      ),
      http.get("https://searx.be/search", () => HttpResponse.text(SEARXNG_JSON_OK)),
    );

    const { provider } = await runSearch(nextQuery(), 5);
    expect(provider).toBe("searxng");
  });

  it("caches results by query+filters", async () => {
    let ddgCalls = 0;
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => {
        ddgCalls++;
        return HttpResponse.text(DDG_HTML_OK);
      }),
    );

    const q = nextQuery();
    await runSearch(q, 5);
    const second = await runSearch(q, 5);

    expect(ddgCalls).toBe(1); // second call was cached
    expect(second.provider).toBe("cache");
  });

  it("does NOT share cache across different filters", async () => {
    let ddgCalls = 0;
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => {
        ddgCalls++;
        return HttpResponse.text(DDG_HTML_OK);
      }),
    );

    const q = nextQuery();
    await runSearch(q, 5, { timeRange: "day" });
    await runSearch(q, 5, { timeRange: "week" });
    expect(ddgCalls).toBe(2);
  });

  it("dedupes results by canonical URL", async () => {
    // Return same URL twice with different query params (utm_source).
    const dupHtml = `
      <div class="result">
        <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fsame.com%2Fx%3Futm_source%3Da">A</a></h2>
        <a class="result__snippet">a</a>
      </div>
      <div class="result">
        <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fsame.com%2Fx%3Futm_source%3Db">B</a></h2>
        <a class="result__snippet">b</a>
      </div>
      <div class="result">
        <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fdifferent.com%2Fx">C</a></h2>
        <a class="result__snippet">c</a>
      </div>
    `;
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text(`<html><body>${dupHtml}</body></html>`),
      ),
    );

    const { results } = await runSearch(nextQuery(), 10);
    expect(results).toHaveLength(2); // a and b collapsed
  });
});
