import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "../setup.js";
import { runDeepResearch } from "../../src/deep-research.js";
import { ARTICLE_HTML } from "../fixtures/pages.js";

let queryCounter = 0;
function uniq(): string {
  return `dr-${++queryCounter}-${Date.now()}`;
}

function ddgResult(url: string, title: string): string {
  return `
    <div class="result">
      <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=${encodeURIComponent(url)}">${title}</a></h2>
      <a class="result__snippet">snippet for ${title}</a>
    </div>
  `;
}

function ddgHtml(...results: string[]): string {
  return `<!DOCTYPE html><html><body>${results.join("\n")}</body></html>`;
}

describe("runDeepResearch", () => {
  it("runs a single query and fetches all results", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text(
          ddgHtml(
            ddgResult("https://a.example.com/p", "Page A"),
            ddgResult("https://b.example.com/p", "Page B"),
          ),
        ),
      ),
      http.get("https://a.example.com/p", () => HttpResponse.text(ARTICLE_HTML)),
      http.get("https://b.example.com/p", () => HttpResponse.text(ARTICLE_HTML)),
    );

    const outcome = await runDeepResearch({
      queries: [uniq()],
      resultsPerQuery: 5,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pages).toHaveLength(2);
    expect(outcome.failures).toHaveLength(0);
    expect(outcome.pages[0]!.content).toBeTruthy();
  });

  it("dedupes URLs that appear across multiple queries", async () => {
    // Each query returns overlapping results; we should fetch each URL once.
    let fetches = 0;

    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text(
          ddgHtml(
            ddgResult("https://shared.example.com/x", "Shared"),
            ddgResult("https://unique-1.example.com/x", "Unique 1"),
          ),
        ),
      ),
      http.get(/shared\.example\.com/, () => {
        fetches++;
        return HttpResponse.text(ARTICLE_HTML);
      }),
      http.get(/unique-1\.example\.com/, () => {
        fetches++;
        return HttpResponse.text(ARTICLE_HTML);
      }),
    );

    // Run with two queries — both will return the same URLs via our handler.
    const outcome = await runDeepResearch({
      queries: [uniq(), uniq()],
      resultsPerQuery: 5,
      maxCharsPerPage: 3_000,
      concurrency: 4,
    });

    expect(fetches).toBe(2); // dedupe worked: each URL fetched once
    expect(outcome.pages).toHaveLength(2);
  });

  it("tracks which query matched each page (matchedQuery)", async () => {
    const q1 = uniq();
    const q2 = uniq();

    // Return different results per query body.
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", async ({ request }) => {
        const body = await request.text();
        if (body.includes(encodeURIComponent(q1))) {
          return HttpResponse.text(
            ddgHtml(ddgResult("https://q1-result.example.com/", "Q1 result")),
          );
        }
        return HttpResponse.text(
          ddgHtml(ddgResult("https://q2-result.example.com/", "Q2 result")),
        );
      }),
      http.get(/q1-result|q2-result/, () => HttpResponse.text(ARTICLE_HTML)),
    );

    const outcome = await runDeepResearch({
      queries: [q1, q2],
      resultsPerQuery: 3,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pages).toHaveLength(2);
    const byQuery = new Map(outcome.pages.map((p) => [p.url, p.matchedQuery]));
    expect(byQuery.get("https://q1-result.example.com/")).toBe(q1);
    expect(byQuery.get("https://q2-result.example.com/")).toBe(q2);
  });

  it("collects failures separately from successes (partial failure)", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text(
          ddgHtml(
            ddgResult("https://good.example.com/", "Good"),
            ddgResult("https://bad.example.com/", "Bad"),
          ),
        ),
      ),
      http.get("https://good.example.com/", () => HttpResponse.text(ARTICLE_HTML)),
      http.get("https://bad.example.com/", () =>
        HttpResponse.text("err", { status: 500 }),
      ),
    );

    const outcome = await runDeepResearch({
      queries: [uniq()],
      resultsPerQuery: 5,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pages).toHaveLength(1);
    expect(outcome.pages[0]!.url).toBe("https://good.example.com/");
    expect(outcome.failures).toHaveLength(1);
    expect(outcome.failures[0]!.url).toBe("https://bad.example.com/");
    expect(outcome.failures[0]!.error).toMatch(/500/);
  });

  it("survives when one query errors (keeps results from the others)", async () => {
    const goodQ = uniq();
    const badQ = uniq();

    // First call: good query returns results. Later calls: simulate provider crash
    // by making all providers fail for the bad query. Since all providers fail,
    // runSearch throws, and deep-research must catch it.
    //
    // We can't distinguish queries in MSW easily here, so: just verify that if
    // SOME queries return nothing, the overall run still produces pages from the ones
    // that worked. Simplest simulation: return results only for goodQ body.
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", async ({ request }) => {
        const body = await request.text();
        if (body.includes(encodeURIComponent(goodQ))) {
          return HttpResponse.text(
            ddgHtml(ddgResult("https://ok.example.com/", "OK")),
          );
        }
        return HttpResponse.text("", { status: 503 });
      }),
      http.get(/searx|priv\.au|tiekoetter/, () =>
        HttpResponse.text("", { status: 503 }),
      ),
      http.get("https://search.brave.com/search", () =>
        HttpResponse.text("", { status: 503 }),
      ),
      http.get("https://ok.example.com/", () => HttpResponse.text(ARTICLE_HTML)),
    );

    const outcome = await runDeepResearch({
      queries: [goodQ, badQ],
      resultsPerQuery: 3,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pages.length).toBeGreaterThanOrEqual(1);
    expect(outcome.pages.some((p) => p.url === "https://ok.example.com/")).toBe(true);
  });

  it("reports tookMs and provider", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text(ddgHtml(ddgResult("https://x.example.com/", "X"))),
      ),
      http.get("https://x.example.com/", () => HttpResponse.text(ARTICLE_HTML)),
    );

    const outcome = await runDeepResearch({
      queries: [uniq()],
      resultsPerQuery: 3,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.tookMs).toBeGreaterThanOrEqual(0);
    expect(outcome.provider).toBe("duckduckgo");
    expect(outcome.queries).toHaveLength(1);
  });
});
