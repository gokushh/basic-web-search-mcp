import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "../setup.js";
import { searchDuckDuckGo } from "../../src/providers/duckduckgo.js";
import { searchBrave } from "../../src/providers/brave.js";
import { searchSearxng } from "../../src/providers/searxng.js";
import {
  DDG_HTML_OK,
  DDG_HTML_MALFORMED,
  DDG_HTML_EMPTY,
  BRAVE_HTML_OK,
  SEARXNG_JSON_OK,
  SEARXNG_JSON_MALFORMED,
} from "../fixtures/search-html.js";

describe("searchDuckDuckGo", () => {
  it("parses valid results and decodes redirect URLs", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => HttpResponse.text(DDG_HTML_OK)),
    );

    const results = await searchDuckDuckGo("test", 5);
    expect(results).toHaveLength(3);
    expect(results[0]).toMatchObject({
      title: "Example A",
      url: "https://example.com/a",
      snippet: "Snippet for A.",
    });
    expect(results[1]!.url).toBe("https://example.com/b");
  });

  it("respects the limit parameter", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => HttpResponse.text(DDG_HTML_OK)),
    );
    const results = await searchDuckDuckGo("test", 2);
    expect(results).toHaveLength(2);
  });

  it("skips malformed results but keeps valid ones", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => HttpResponse.text(DDG_HTML_MALFORMED)),
    );
    const results = await searchDuckDuckGo("test", 5);
    expect(results).toHaveLength(1);
    expect(results[0]!.url).toBe("https://good.example.com");
  });

  it("returns empty array on empty HTML", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () => HttpResponse.text(DDG_HTML_EMPTY)),
    );
    const results = await searchDuckDuckGo("test", 5);
    expect(results).toEqual([]);
  });

  it("throws on non-200 status", async () => {
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", () =>
        HttpResponse.text("", { status: 429 }),
      ),
    );
    await expect(searchDuckDuckGo("test", 5)).rejects.toThrow(/429/);
  });

  it("forwards language and timeRange filters", async () => {
    let capturedBody = "";
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", async ({ request }) => {
        capturedBody = await request.text();
        return HttpResponse.text(DDG_HTML_OK);
      }),
    );

    await searchDuckDuckGo("hello", 3, { language: "pt-BR", timeRange: "week" });

    expect(capturedBody).toContain("kl=br-pt");
    expect(capturedBody).toContain("df=w");
  });

  it("appends site: operator when site filter is given", async () => {
    let capturedBody = "";
    mswServer.use(
      http.post("https://html.duckduckgo.com/html/", async ({ request }) => {
        capturedBody = await request.text();
        return HttpResponse.text(DDG_HTML_OK);
      }),
    );

    await searchDuckDuckGo("react hooks", 3, { site: "react.dev" });
    // URL-encoded: "react hooks site:react.dev"
    expect(decodeURIComponent(capturedBody)).toContain("site:react.dev");
  });
});

describe("searchBrave", () => {
  it("parses valid results", async () => {
    mswServer.use(
      http.get("https://search.brave.com/search", () => HttpResponse.text(BRAVE_HTML_OK)),
    );
    const results = await searchBrave("test", 5);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      title: "Brave A",
      url: "https://brave-a.example.com",
      snippet: "Snippet Brave A",
    });
  });

  it("throws on non-200 status", async () => {
    mswServer.use(
      http.get("https://search.brave.com/search", () =>
        HttpResponse.text("blocked", { status: 403 }),
      ),
    );
    await expect(searchBrave("test", 5)).rejects.toThrow(/403/);
  });

  it("forwards freshness param from timeRange", async () => {
    let capturedUrl = "";
    mswServer.use(
      http.get("https://search.brave.com/search", ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.text(BRAVE_HTML_OK);
      }),
    );
    await searchBrave("news", 3, { timeRange: "day" });
    expect(capturedUrl).toContain("freshness=pd");
  });
});

describe("searchSearxng", () => {
  it("parses valid JSON results", async () => {
    mswServer.use(
      http.get("https://searx.be/search", () => HttpResponse.text(SEARXNG_JSON_OK)),
    );
    const results = await searchSearxng("test", 5);
    expect(results).toHaveLength(2); // one filtered out (missing url)
    expect(results[0]!.url).toBe("https://searx-a.example.com");
  });

  it("filters out results missing url or title", async () => {
    mswServer.use(
      http.get("https://searx.be/search", () => HttpResponse.text(SEARXNG_JSON_OK)),
    );
    const results = await searchSearxng("test", 5);
    for (const r of results) {
      expect(r.url).toBeTruthy();
      expect(r.title).toBeTruthy();
    }
  });

  it("falls through to the next instance on failure", async () => {
    const originalEnv = process.env.SEARXNG_INSTANCES;
    process.env.SEARXNG_INSTANCES = "https://first.example,https://second.example";

    mswServer.use(
      http.get("https://first.example/search", () =>
        HttpResponse.text("err", { status: 500 }),
      ),
      http.get("https://second.example/search", () =>
        HttpResponse.text(SEARXNG_JSON_OK),
      ),
    );

    try {
      const results = await searchSearxng("test", 5);
      expect(results).toHaveLength(2);
    } finally {
      process.env.SEARXNG_INSTANCES = originalEnv;
    }
  });

  it("throws when ALL instances fail", async () => {
    const originalEnv = process.env.SEARXNG_INSTANCES;
    process.env.SEARXNG_INSTANCES = "https://a.example,https://b.example";

    mswServer.use(
      http.get("https://a.example/search", () =>
        HttpResponse.text("err", { status: 500 }),
      ),
      http.get("https://b.example/search", () =>
        HttpResponse.text("err", { status: 500 }),
      ),
    );

    try {
      await expect(searchSearxng("test", 5)).rejects.toThrow(/instances failed/);
    } finally {
      process.env.SEARXNG_INSTANCES = originalEnv;
    }
  });

  it("falls through on malformed JSON", async () => {
    const originalEnv = process.env.SEARXNG_INSTANCES;
    process.env.SEARXNG_INSTANCES = "https://a.example,https://b.example";

    mswServer.use(
      http.get("https://a.example/search", () => HttpResponse.text(SEARXNG_JSON_MALFORMED)),
      http.get("https://b.example/search", () => HttpResponse.text(SEARXNG_JSON_OK)),
    );

    try {
      const results = await searchSearxng("test", 5);
      expect(results).toHaveLength(2);
    } finally {
      process.env.SEARXNG_INSTANCES = originalEnv;
    }
  });

  it("sends language and time_range params", async () => {
    const originalEnv = process.env.SEARXNG_INSTANCES;
    process.env.SEARXNG_INSTANCES = "https://a.example";

    let capturedUrl = "";
    mswServer.use(
      http.get("https://a.example/search", ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.text(SEARXNG_JSON_OK);
      }),
    );

    try {
      await searchSearxng("test", 3, { language: "pt-BR", timeRange: "month" });
      expect(capturedUrl).toContain("language=pt-BR");
      expect(capturedUrl).toContain("time_range=month");
    } finally {
      process.env.SEARXNG_INSTANCES = originalEnv;
    }
  });
});
