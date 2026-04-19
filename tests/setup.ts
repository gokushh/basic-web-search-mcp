import { afterAll, afterEach, beforeAll } from "vitest";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";

// Default handlers applied to every test. SearXNG has multiple default
// instances and tests often mock only one — the rest should return 500
// so the provider moves on through its internal fallback chain.
const defaultHandlers = [
  http.get(/search\.inetol\.net|priv\.au|searx\.tiekoetter\.com/, () =>
    HttpResponse.text("", { status: 500 }),
  ),
];

export const mswServer = setupServer(...defaultHandlers);

beforeAll(() => mswServer.listen({ onUnhandledRequest: "error" }));
afterEach(() => mswServer.resetHandlers(...defaultHandlers));
afterAll(() => mswServer.close());
