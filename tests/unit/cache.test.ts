import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TTLCache } from "../../src/lib/cache.js";

describe("TTLCache", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("returns undefined for missing keys", () => {
    const c = new TTLCache<number>(1000);
    expect(c.get("x")).toBeUndefined();
  });

  it("returns a value set within TTL", () => {
    const c = new TTLCache<number>(1000);
    c.set("x", 42);
    expect(c.get("x")).toBe(42);
  });

  it("expires entries after TTL", () => {
    const c = new TTLCache<number>(1000);
    c.set("x", 42);
    vi.advanceTimersByTime(1001);
    expect(c.get("x")).toBeUndefined();
  });

  it("does NOT expire exactly at TTL boundary", () => {
    const c = new TTLCache<number>(1000);
    c.set("x", 42);
    vi.advanceTimersByTime(1000);
    // At exactly ttl, expiresAt === now, and we only expire when now > expiresAt.
    expect(c.get("x")).toBe(42);
  });

  it("evicts oldest when over maxEntries", () => {
    const c = new TTLCache<number>(10_000, 2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3); // evicts "a"
    expect(c.get("a")).toBeUndefined();
    expect(c.get("b")).toBe(2);
    expect(c.get("c")).toBe(3);
  });

  it("overwrites existing keys without evicting others", () => {
    const c = new TTLCache<number>(10_000, 2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("a", 99); // should not evict b
    expect(c.get("a")).toBe(99);
    expect(c.get("b")).toBe(2);
  });

  it("handles TTL of zero (always expired)", () => {
    const c = new TTLCache<number>(0);
    c.set("x", 1);
    vi.advanceTimersByTime(1);
    expect(c.get("x")).toBeUndefined();
  });
});
