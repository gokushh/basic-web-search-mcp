import { describe, it, expect } from "vitest";
import {
  buildQuery,
  ddgTimeParam,
  braveTimeParam,
  searxTimeParam,
} from "../../src/lib/filters.js";

describe("buildQuery", () => {
  it("returns query unchanged when no filters", () => {
    expect(buildQuery("hello world")).toBe("hello world");
  });

  it("appends site: operator", () => {
    expect(buildQuery("useEffect", { site: "react.dev" })).toBe(
      "useEffect site:react.dev",
    );
  });

  it("does not double-add site: when user already typed it", () => {
    expect(buildQuery("useEffect site:react.dev", { site: "blog.com" })).toBe(
      "useEffect site:react.dev",
    );
  });

  it("is case-insensitive for existing site: check", () => {
    expect(buildQuery("x SITE:a.com", { site: "b.com" })).toBe("x SITE:a.com");
  });
});

describe("time param mapping", () => {
  it.each([
    ["day", "d"],
    ["week", "w"],
    ["month", "m"],
    ["year", "y"],
  ] as const)("DDG: %s -> %s", (input, expected) => {
    expect(ddgTimeParam(input)).toBe(expected);
  });

  it("DDG returns null for 'any' or undefined", () => {
    expect(ddgTimeParam("any")).toBeNull();
    expect(ddgTimeParam(undefined)).toBeNull();
  });

  it.each([
    ["day", "pd"],
    ["week", "pw"],
    ["month", "pm"],
    ["year", "py"],
  ] as const)("Brave: %s -> %s", (input, expected) => {
    expect(braveTimeParam(input)).toBe(expected);
  });

  it.each([
    ["day", "day"],
    ["week", "week"],
    ["month", "month"],
    ["year", "year"],
  ] as const)("SearXNG: %s -> %s", (input, expected) => {
    expect(searxTimeParam(input)).toBe(expected);
  });
});
