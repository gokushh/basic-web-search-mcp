import { describe, it, expect } from "vitest";
import { isLikelySpaShell } from "../../src/lib/fetcher.js";
import { SPA_SHELL_HTML, CONTENT_RICH_HTML, ARTICLE_HTML } from "../fixtures/pages.js";

describe("isLikelySpaShell", () => {
  it("detects a typical React/Vue shell with empty root div", () => {
    expect(isLikelySpaShell(SPA_SHELL_HTML)).toBe(true);
  });

  it("does not flag content-rich pages", () => {
    expect(isLikelySpaShell(CONTENT_RICH_HTML)).toBe(false);
  });

  it("does not flag a real article", () => {
    expect(isLikelySpaShell(ARTICLE_HTML)).toBe(false);
  });

  it("flags empty body", () => {
    expect(isLikelySpaShell("<html><body></body></html>")).toBe(true);
  });

  it("flags body with only script tags (no visible text)", () => {
    const html = `<html><body><script>var x=1</script><script>var y=2</script></body></html>`;
    expect(isLikelySpaShell(html)).toBe(true);
  });

  it("flags pages with more scripts than <p> and short text", () => {
    const html = `<html><body>
      <p>one short paragraph</p>
      <script>1</script><script>2</script><script>3</script>
    </body></html>`;
    expect(isLikelySpaShell(html)).toBe(true);
  });

  it("does NOT flag a page with lots of text even if it has many scripts", () => {
    const longText = "<p>" + "word ".repeat(500) + "</p>";
    const scripts = "<script>1</script>".repeat(20);
    const html = `<html><body>${longText}${scripts}</body></html>`;
    expect(isLikelySpaShell(html)).toBe(false);
  });

  it("handles HTML without <body> tag (treats whole doc as body-ish)", () => {
    expect(isLikelySpaShell("<div>tiny</div>")).toBe(true);
  });
});
