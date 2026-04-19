import { describe, it, expect } from "vitest";
import { canonicalUrl } from "../../src/search.js";

describe("canonicalUrl", () => {
  it("strips utm_* params", () => {
    const u = "https://example.com/x?utm_source=a&utm_medium=b&foo=bar";
    expect(canonicalUrl(u)).toBe("https://example.com/x?foo=bar");
  });

  it("strips ref and source params", () => {
    const u = "https://example.com/x?ref=twitter&source=hn&keep=yes";
    expect(canonicalUrl(u)).toBe("https://example.com/x?keep=yes");
  });

  it("strips the hash fragment", () => {
    expect(canonicalUrl("https://example.com/x#section-3")).toBe("https://example.com/x");
  });

  it("strips trailing slash", () => {
    expect(canonicalUrl("https://example.com/")).toBe("https://example.com");
  });

  it("returns original string on invalid URL", () => {
    expect(canonicalUrl("not-a-url")).toBe("not-a-url");
  });

  it("does not confuse utm_ prefix with genuine params", () => {
    // 'utm' (no underscore) should NOT be stripped.
    const u = "https://example.com/x?utm=keep-me&utm_source=drop";
    expect(canonicalUrl(u)).toBe("https://example.com/x?utm=keep-me");
  });

  it("handles URLs with ports", () => {
    expect(canonicalUrl("https://example.com:8080/x?utm_source=a")).toBe(
      "https://example.com:8080/x",
    );
  });

  it("treats two equivalent URLs as identical after canonicalization", () => {
    const a = "https://example.com/path?utm_source=a&utm_medium=b#top";
    const b = "https://example.com/path/";
    expect(canonicalUrl(a)).toBe(canonicalUrl(b));
  });
});
