#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import {
  FetchInputSchema,
  SearchInputSchema,
  DeepResearchInputSchema,
  BrowseSiteInputSchema,
} from "./schemas.js";
import { runSearch } from "./search.js";
import { fetchAndExtract } from "./fetch.js";
import { runDeepResearch } from "./deep-research.js";
import { runBrowseSite } from "./browse-site.js";

const server = new McpServer({ name: "web-search-mcp", version: "2.0.0" });

server.registerTool(
  "web_search",
  {
    title: "Web search",
    description:
      "Search the web for URLs + snippets. Returns titles, URLs, and short snippets — does NOT read page content. " +
      "Use when you need to discover sources or get a quick overview. For reading pages, use web_fetch or deep_research afterward.\n\n" +
      "EXAMPLES:\n" +
      "- Latest news: { query: 'openai gpt-5 release', timeRange: 'week' }\n" +
      "- Specific site: { query: 'server actions', site: 'nextjs.org' }\n" +
      "- Localized: { query: 'eleições 2026', language: 'pt-BR' }",
    inputSchema: SearchInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ query, limit, site, timeRange, language }) => {
    try {
      const { provider, results } = await runSearch(query, limit, {
        site,
        timeRange,
        language,
      });
      return {
        content: [
          { type: "text", text: JSON.stringify({ provider, query, results }, null, 2) },
        ],
      };
    } catch (err) {
      return {
        isError: true,
        content: [
          { type: "text", text: `web_search failed: ${(err as Error).message}` },
        ],
      };
    }
  },
);

server.registerTool(
  "web_fetch",
  {
    title: "Fetch webpage",
    description:
      "Download a URL and return its main content as Markdown (default) or plain text. " +
      "Use this when the user gives you a specific URL, or after web_search to read one specific result.\n\n" +
      "EXAMPLES:\n" +
      "- Read docs: { url: 'https://zod.dev/?id=basic-usage', format: 'markdown' }\n" +
      "- Get outbound links: { url: '...', includeLinks: true }\n\n" +
      "Note: If ENABLE_PLAYWRIGHT=true is set, SPA pages will be rendered with a headless browser automatically.",
    inputSchema: FetchInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ url, maxChars, format, includeLinks }) => {
    try {
      const page = await fetchAndExtract({ url, maxChars, format, includeLinks });
      return { content: [{ type: "text", text: JSON.stringify(page, null, 2) }] };
    } catch (err) {
      return {
        isError: true,
        content: [
          { type: "text", text: `web_fetch failed: ${(err as Error).message}` },
        ],
      };
    }
  },
);

server.registerTool(
  "deep_research",
  {
    title: "Deep research",
    description:
      "Run one or more searches in parallel and fetch the top results, returning extracted content from all unique pages. " +
      "Prefer this over calling web_search + multiple web_fetch. Supports MULTIPLE queries for comparative research.\n\n" +
      "EXAMPLES:\n" +
      "- Single topic: { queries: ['rust async runtime comparison'], resultsPerQuery: 4 }\n" +
      "- Comparative: { queries: ['nextjs server actions', 'nextjs server actions vs trpc', 'server actions limitations'] }\n" +
      "- Scoped: { queries: ['authentication'], site: 'nextjs.org' }",
    inputSchema: DeepResearchInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({
    queries,
    resultsPerQuery,
    maxCharsPerPage,
    concurrency,
    site,
    timeRange,
    language,
  }) => {
    try {
      const outcome = await runDeepResearch({
        queries,
        resultsPerQuery,
        maxCharsPerPage,
        concurrency,
        filters: { site, timeRange, language },
      });
      return { content: [{ type: "text", text: JSON.stringify(outcome, null, 2) }] };
    } catch (err) {
      return {
        isError: true,
        content: [
          { type: "text", text: `deep_research failed: ${(err as Error).message}` },
        ],
      };
    }
  },
);

server.registerTool(
  "browse_site",
  {
    title: "Browse site",
    description:
      "Crawl a single website by following internal links (BFS). Respects robots.txt. Use for studying documentation or exploring a known site.\n\n" +
      "EXAMPLES:\n" +
      "- Study a library's docs: { startUrl: 'https://zod.dev', maxPages: 8, maxDepth: 1 }\n" +
      "- Explore API reference: { startUrl: 'https://nextjs.org/docs', pathPrefix: '/docs', maxPages: 10, maxDepth: 2 }\n\n" +
      "Do NOT use for discovery — use web_search for that. Do NOT use on SPAs without ENABLE_PLAYWRIGHT=true.",
    inputSchema: BrowseSiteInputSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ startUrl, maxPages, maxDepth, maxCharsPerPage, pathPrefix, concurrency }) => {
    try {
      const outcome = await runBrowseSite({
        startUrl,
        maxPages,
        maxDepth,
        maxCharsPerPage,
        pathPrefix,
        concurrency,
      });
      return { content: [{ type: "text", text: JSON.stringify(outcome, null, 2) }] };
    } catch (err) {
      return {
        isError: true,
        content: [
          { type: "text", text: `browse_site failed: ${(err as Error).message}` },
        ],
      };
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write("[web-search-mcp] ready (v2)\n");
