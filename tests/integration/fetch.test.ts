import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "../setup.js";
import { fetchAndExtract } from "../../src/fetch.js";
import { ARTICLE_HTML, UNICODE_HTML } from "../fixtures/pages.js";

// Each test uses a fresh URL to avoid the fetch-level cache.
function nextUrl(slug: string): string {
  return `https://fetch-test.example.com/${slug}-${Date.now()}-${Math.random()}`;
}

describe("fetchAndExtract", () => {
  it("extracts article content as markdown by default", async () => {
    const url = nextUrl("article");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 10_000 });

    expect(page.format).toBe("markdown");
    expect(page.title).toBe("The Real Title");
    expect(page.content).toContain("long article body");
    expect(page.content).not.toContain("Site footer");
    // The <script> content should be stripped — but "console.log(x)" INSIDE
    // the code block is legitimate content. Check that the script-tag-only
    // text "should be stripped" is gone.
    expect(page.content).not.toContain("should be stripped");
    expect(page.renderedWith).toBe("http");
  });

  it("preserves code blocks with language hints", async () => {
    const url = nextUrl("code");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 10_000 });
    expect(page.content).toContain("```typescript");
    expect(page.content).toContain("const x: number = 42");
  });

  it("returns plain text when format=text", async () => {
    const url = nextUrl("text");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 10_000, format: "text" });
    expect(page.format).toBe("text");
    expect(page.content).not.toContain("```");
    expect(page.content).not.toContain("#");
  });

  it("truncates content and marks truncated=true", async () => {
    const url = nextUrl("trunc");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 50 });
    expect(page.truncated).toBe(true);
    expect(page.content).toContain("…[truncated]");
    // 50 chars + the appended "…[truncated]" marker
    expect(page.content.length).toBeLessThanOrEqual(50 + "\n\n…[truncated]".length);
  });

  it("does NOT mark truncated when content fits", async () => {
    const url = nextUrl("notrunc");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 100_000 });
    expect(page.truncated).toBe(false);
    expect(page.content).not.toContain("…[truncated]");
  });

  it("handles unicode content without corruption", async () => {
    const url = nextUrl("unicode");
    mswServer.use(http.get(url, () => HttpResponse.text(UNICODE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 10_000, format: "text" });
    expect(page.content).toContain("café");
    expect(page.content).toContain("🚀");
  });

  it("includes outbound links when includeLinks=true", async () => {
    const url = nextUrl("links");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 10_000, includeLinks: true });

    expect(page.links).toBeDefined();
    expect(page.links!.some((l) => l.startsWith("https://external.example.com"))).toBe(true);
    // mailto: links should be filtered out
    expect(page.links!.some((l) => l.startsWith("mailto:"))).toBe(false);
    // Relative links should be resolved to absolute
    expect(page.links!.every((l) => l.startsWith("http"))).toBe(true);
  });

  it("omits links field when includeLinks=false", async () => {
    const url = nextUrl("nolinks");
    mswServer.use(http.get(url, () => HttpResponse.text(ARTICLE_HTML)));

    const page = await fetchAndExtract({ url, maxChars: 10_000 });
    expect(page.links).toBeUndefined();
  });

  it("throws a clear error on HTTP error status", async () => {
    const url = nextUrl("404");
    mswServer.use(http.get(url, () => HttpResponse.text("not found", { status: 404 })));

    await expect(fetchAndExtract({ url, maxChars: 5_000 })).rejects.toThrow(/404/);
  });

  it("falls back to body text when Readability fails to parse", async () => {
    const url = nextUrl("bad");
    // Page with no article-like content; Readability may return null.
    const html = "<html><body><div>some bare text content that is still useful</div></body></html>";
    mswServer.use(http.get(url, () => HttpResponse.text(html)));

    const page = await fetchAndExtract({ url, maxChars: 5_000, format: "text" });
    expect(page.content).toContain("some bare text");
  });

  it("caches identical requests", async () => {
    const url = nextUrl("cache");
    let hits = 0;
    mswServer.use(
      http.get(url, () => {
        hits++;
        return HttpResponse.text(ARTICLE_HTML);
      }),
    );

    await fetchAndExtract({ url, maxChars: 5_000 });
    await fetchAndExtract({ url, maxChars: 5_000 });
    expect(hits).toBe(1);
  });

  it("does NOT share cache across different formats/maxChars", async () => {
    const url = nextUrl("formats");
    let hits = 0;
    mswServer.use(
      http.get(url, () => {
        hits++;
        return HttpResponse.text(ARTICLE_HTML);
      }),
    );

    await fetchAndExtract({ url, maxChars: 5_000, format: "markdown" });
    await fetchAndExtract({ url, maxChars: 5_000, format: "text" });
    expect(hits).toBe(2);
  });
});
