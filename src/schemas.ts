import { z } from "zod";

export const SearchResultSchema = z.object({
  title: z.string(),
  url: z.string().url(),
  snippet: z.string(),
});
export type SearchResult = z.infer<typeof SearchResultSchema>;

const TimeRangeSchema = z
  .enum(["day", "week", "month", "year", "any"])
  .default("any")
  .describe("Restrict results by recency. Use 'day' for breaking news, 'week' for recent events, 'month' for current topics. Default 'any' for stable information like docs or reference material.");

const SiteFilterSchema = z
  .string()
  .optional()
  .describe("Restrict to a single domain. Example: 'github.com', 'docs.python.org', 'stackoverflow.com'. Use when you know the authoritative source.");

const LanguageSchema = z
  .string()
  .optional()
  .describe("BCP-47 language code to bias results, e.g. 'pt-BR', 'en-US', 'es-ES'.");

export const SearchInputSchema = {
  query: z
    .string()
    .min(1)
    .describe(
      "Search query. Use keywords like in a Google search — not a full question. " +
      "Good: 'nextjs 15 server actions tutorial'. Bad: 'can you tell me how to use server actions in nextjs 15?'.",
    ),
  limit: z.number().int().min(1).max(10).default(5).describe("Max results to return (1-10)."),
  site: SiteFilterSchema,
  timeRange: TimeRangeSchema,
  language: LanguageSchema,
};

export const FetchInputSchema = {
  url: z.string().url().describe("Full URL to fetch (must start with http:// or https://)."),
  maxChars: z
    .number()
    .int()
    .min(500)
    .max(50_000)
    .default(8_000)
    .describe("Truncate extracted content to this many characters. Raise for long articles, lower to save context."),
  format: z
    .enum(["markdown", "text"])
    .default("markdown")
    .describe(
      "Output format. Use 'markdown' (default) for documentation, articles, or anything with code blocks and structure. Use 'text' only when you want plain prose with no formatting.",
    ),
  includeLinks: z
    .boolean()
    .default(false)
    .describe("If true, also return the list of outbound links on the page. Useful for navigation."),
};

export const DeepResearchInputSchema = {
  queries: z
    .array(z.string().min(1))
    .min(1)
    .max(5)
    .describe(
      "One or more search queries. Use MULTIPLE queries for comparative or strategic research — e.g. ['nextjs server actions', 'nextjs server actions vs trpc', 'nextjs server actions limitations']. Use a SINGLE query for focused topics.",
    ),
  resultsPerQuery: z
    .number()
    .int()
    .min(1)
    .max(6)
    .default(3)
    .describe("How many results to fetch per query. Keep low (2-3) when using multiple queries."),
  maxCharsPerPage: z
    .number()
    .int()
    .min(500)
    .max(20_000)
    .default(4_000)
    .describe("Truncate each page to this many characters."),
  concurrency: z.number().int().min(1).max(8).default(4).describe("Max simultaneous fetches."),
  site: SiteFilterSchema,
  timeRange: TimeRangeSchema,
  language: LanguageSchema,
};

export const BrowseSiteInputSchema = {
  startUrl: z.string().url().describe("URL to start browsing from. Usually the homepage of a docs site or a section index."),
  maxPages: z
    .number()
    .int()
    .min(1)
    .max(20)
    .default(5)
    .describe("Max number of pages to visit in total."),
  maxDepth: z
    .number()
    .int()
    .min(0)
    .max(3)
    .default(1)
    .describe("How many link-hops deep to follow from startUrl. 0 = only startUrl, 1 = startUrl + its direct links."),
  maxCharsPerPage: z
    .number()
    .int()
    .min(500)
    .max(10_000)
    .default(3_000)
    .describe("Truncate each page to this many characters."),
  pathPrefix: z
    .string()
    .optional()
    .describe("Only follow links whose path starts with this prefix, e.g. '/docs' or '/api'. Prevents wandering off into blog posts."),
  concurrency: z.number().int().min(1).max(6).default(3).describe("Max simultaneous fetches."),
};
