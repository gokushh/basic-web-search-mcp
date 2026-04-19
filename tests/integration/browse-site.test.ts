import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "../setup.js";
import { runBrowseSite } from "../../src/browse-site.js";
import { DOCS_INDEX_HTML, DOCS_PAGE_HTML, ROBOTS_TXT } from "../fixtures/pages.js";

function setupDocsSite() {
  mswServer.use(
    http.get("https://docs.example.com/robots.txt", () =>
      HttpResponse.text("User-agent: *\n"),
    ),
    http.get("https://docs.example.com/", () => HttpResponse.text(DOCS_INDEX_HTML)),
    http.get("https://docs.example.com/docs/getting-started", () =>
      HttpResponse.text(DOCS_PAGE_HTML("Getting Started")),
    ),
    http.get("https://docs.example.com/docs/api", () =>
      HttpResponse.text(DOCS_PAGE_HTML("API Reference")),
    ),
    http.get("https://docs.example.com/docs/deep-link", () =>
      HttpResponse.text(DOCS_PAGE_HTML("Deep Link")),
    ),
    http.get("https://docs.example.com/blog/something", () =>
      HttpResponse.text(DOCS_PAGE_HTML("Blog Post")),
    ),
    http.get("https://external.example.com/page", () =>
      HttpResponse.text(DOCS_PAGE_HTML("External")),
    ),
  );
}

describe("runBrowseSite", () => {
  it("visits startUrl only when maxDepth=0", async () => {
    setupDocsSite();
    const outcome = await runBrowseSite({
      startUrl: "https://docs.example.com/",
      maxPages: 10,
      maxDepth: 0,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pagesVisited).toBe(1);
    expect(outcome.pages[0]!.depth).toBe(0);
  });

  it("follows links at depth 1", async () => {
    setupDocsSite();
    const outcome = await runBrowseSite({
      startUrl: "https://docs.example.com/",
      maxPages: 10,
      maxDepth: 1,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pagesVisited).toBeGreaterThan(1);
    const urls = outcome.pages.map((p) => p.url);
    expect(urls).toContain("https://docs.example.com/docs/getting-started");
    expect(urls).toContain("https://docs.example.com/docs/api");
  });

  it("respects maxPages limit", async () => {
    setupDocsSite();
    const outcome = await runBrowseSite({
      startUrl: "https://docs.example.com/",
      maxPages: 2,
      maxDepth: 2,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pagesVisited).toBe(2);
  });

  it("does NOT follow links outside the domain", async () => {
    setupDocsSite();
    const outcome = await runBrowseSite({
      startUrl: "https://docs.example.com/",
      maxPages: 10,
      maxDepth: 2,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    const urls = outcome.pages.map((p) => p.url);
    expect(urls.every((u) => u.startsWith("https://docs.example.com"))).toBe(true);
    expect(urls).not.toContain("https://external.example.com/page");
  });

  it("honors pathPrefix filter", async () => {
    setupDocsSite();
    const outcome = await runBrowseSite({
      startUrl: "https://docs.example.com/",
      maxPages: 10,
      maxDepth: 2,
      maxCharsPerPage: 3_000,
      pathPrefix: "/docs",
      concurrency: 2,
    });

    const urls = outcome.pages.map((p) => p.url);
    expect(urls.some((u) => u.includes("/blog/"))).toBe(false);
  });

  it("skips URLs disallowed by robots.txt", async () => {
    mswServer.use(
      http.get("https://example.org/robots.txt", () => HttpResponse.text(ROBOTS_TXT)),
      http.get("https://example.org/", () =>
        HttpResponse.text(`<html><body>
          <a href="/public/ok">ok</a>
          <a href="/private/secret">secret</a>
        </body></html>`),
      ),
      http.get("https://example.org/public/ok", () =>
        HttpResponse.text(DOCS_PAGE_HTML("OK")),
      ),
      http.get("https://example.org/private/secret", () =>
        HttpResponse.text(DOCS_PAGE_HTML("SECRET")),
      ),
    );

    const outcome = await runBrowseSite({
      startUrl: "https://example.org/",
      maxPages: 10,
      maxDepth: 1,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    const urls = outcome.pages.map((p) => p.url);
    expect(urls).toContain("https://example.org/public/ok");
    expect(urls).not.toContain("https://example.org/private/secret");
    expect(outcome.skipped.some((s) => s.reason.includes("robots"))).toBe(true);
  });

  it("continues when robots.txt fetch fails (treats as no restrictions)", async () => {
    mswServer.use(
      http.get("https://norobots.example.com/robots.txt", () =>
        HttpResponse.text("", { status: 500 }),
      ),
      http.get("https://norobots.example.com/", () =>
        HttpResponse.text(DOCS_PAGE_HTML("Home")),
      ),
    );

    const outcome = await runBrowseSite({
      startUrl: "https://norobots.example.com/",
      maxPages: 3,
      maxDepth: 0,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(outcome.pagesVisited).toBe(1);
  });

  it("skips binary-ish URLs (PDFs, images)", async () => {
    setupDocsSite();
    const outcome = await runBrowseSite({
      startUrl: "https://docs.example.com/",
      maxPages: 10,
      maxDepth: 1,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    const urls = outcome.pages.map((p) => p.url);
    expect(urls.some((u) => u.endsWith(".pdf"))).toBe(false);
  });

  it("does not revisit the same URL", async () => {
    let homeHits = 0;
    mswServer.use(
      http.get("https://loop.example.com/robots.txt", () => HttpResponse.text("")),
      http.get("https://loop.example.com/", () => {
        homeHits++;
        return HttpResponse.text(
          `<html><body><a href="/">self</a><a href="/page">page</a></body></html>`,
        );
      }),
      http.get("https://loop.example.com/page", () =>
        HttpResponse.text(
          `<html><body><a href="/">back home</a></body></html>`,
        ),
      ),
    );

    await runBrowseSite({
      startUrl: "https://loop.example.com/",
      maxPages: 10,
      maxDepth: 3,
      maxCharsPerPage: 3_000,
      concurrency: 2,
    });

    expect(homeHits).toBe(1); // visited only once despite cyclic links
  });
});
