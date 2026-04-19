import { describe, it, expect } from "vitest";
import {
  parseRobotsForUserAgent,
  isDisallowedByRobots,
} from "../../src/lib/robots.js";
import { ROBOTS_TXT } from "../fixtures/pages.js";

describe("parseRobotsForUserAgent", () => {
  it("picks up Disallow entries for User-agent: *", () => {
    const rules = parseRobotsForUserAgent(ROBOTS_TXT, "*");
    expect(rules).toEqual(["/private", "/admin"]);
  });

  it("does not leak rules from other user agents", () => {
    const rules = parseRobotsForUserAgent(ROBOTS_TXT, "*");
    expect(rules).not.toContain("/private-for-google");
  });

  it("matches specific user-agent block", () => {
    const rules = parseRobotsForUserAgent(ROBOTS_TXT, "Googlebot");
    expect(rules).toEqual(["/private-for-google"]);
  });

  it("ignores inline comments and standalone comment lines", () => {
    const txt = `
# standalone
User-agent: *
Disallow: /x # trailing comment
Disallow: /y
`;
    expect(parseRobotsForUserAgent(txt, "*")).toEqual(["/x", "/y"]);
  });

  it("handles CRLF line endings", () => {
    const txt = "User-agent: *\r\nDisallow: /x\r\nDisallow: /y\r\n";
    expect(parseRobotsForUserAgent(txt, "*")).toEqual(["/x", "/y"]);
  });

  it("skips empty Disallow lines (means allow-all)", () => {
    const txt = "User-agent: *\nDisallow:\n";
    expect(parseRobotsForUserAgent(txt, "*")).toEqual([]);
  });

  it("returns empty array for empty input", () => {
    expect(parseRobotsForUserAgent("", "*")).toEqual([]);
  });

  it("handles paths with colons (doesn't mangle them)", () => {
    const txt = "User-agent: *\nDisallow: /api/v1:beta";
    expect(parseRobotsForUserAgent(txt, "*")).toEqual(["/api/v1:beta"]);
  });

  it("is case-insensitive for user-agent matching", () => {
    const txt = "User-agent: MyBot\nDisallow: /x";
    expect(parseRobotsForUserAgent(txt, "mybot")).toEqual(["/x"]);
  });
});

describe("isDisallowedByRobots", () => {
  it("blocks URLs matching a disallowed prefix", () => {
    expect(isDisallowedByRobots("https://a.com/private/x", ["/private"])).toBe(true);
  });

  it("allows URLs not matching any prefix", () => {
    expect(isDisallowedByRobots("https://a.com/public/x", ["/private"])).toBe(false);
  });

  it("empty disallow list allows everything", () => {
    expect(isDisallowedByRobots("https://a.com/anywhere", [])).toBe(false);
  });

  it("ignores empty prefix entries (no 'block-everything' bug)", () => {
    // If /'' were treated as a match-all prefix, we'd block everything.
    expect(isDisallowedByRobots("https://a.com/x", [""])).toBe(false);
  });

  it("returns false for invalid URLs", () => {
    expect(isDisallowedByRobots("not-a-url", ["/private"])).toBe(false);
  });

  it("is exact-prefix (matches /admin but also /administration)", () => {
    // Note: real robots.txt spec uses prefix matching, so /admin matches /administration.
    // This documents our actual behavior.
    expect(isDisallowedByRobots("https://a.com/administration", ["/admin"])).toBe(true);
  });
});
