import { Firecrawl } from "@mendable/firecrawl-js";
import { assertSafeExternalUrl } from "../security/url-validator";

export const FIRECRAWL_LIMITS = {
  MAX_SEARCH_RESULTS: 8,
  MAX_CRAWL_PAGES: 5,
  MAX_MAP_URLS: 25,
  MAX_MARKDOWN_CHARS_PER_PAGE: 4000,
  SEARCH_TIMEOUT_MS: 25000,
  SCRAPE_TIMEOUT_MS: 25000,
  CRAWL_TIMEOUT_MS: 45000,
} as const;

export type FirecrawlErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_URL"
  | "UNAUTHORIZED"
  | "CREDIT_EXHAUSTED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "UPSTREAM_ERROR";

export class FirecrawlError extends Error {
  readonly code: FirecrawlErrorCode;
  readonly statusCode?: number;

  constructor(code: FirecrawlErrorCode, message: string, statusCode?: number) {
    super(message);
    this.name = "FirecrawlError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface LiveWebSearchResult {
  title: string;
  url: string;
  description: string;
  markdown?: string;
}

export interface ScrapedPageResult {
  url: string;
  title: string;
  description: string;
  markdown: string;
  links: string[];
  metadata: Record<string, unknown>;
}

export interface WebsiteCrawlResult {
  rootUrl: string;
  pages: ScrapedPageResult[];
  discoveredUrls: string[];
  combinedMarkdown: string;
  crawledPagesCount: number;
  crawledAt: string;
}

let cachedClient: Firecrawl | null = null;
let cachedApiKey: string | null = null;

/**
 * Validates that FIRECRAWL_API_KEY is configured server-side and returns
 * a centralized Firecrawl SDK instance.
 */
export function getFirecrawlClient(): Firecrawl {
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey) {
    throw new FirecrawlError(
      "MISSING_API_KEY",
      "Firecrawl API key is not configured on the server.",
      503
    );
  }

  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }

  cachedClient = new Firecrawl({ apiKey });
  cachedApiKey = apiKey;
  return cachedClient;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new FirecrawlError(
          "TIMEOUT",
          `Firecrawl ${label} timed out after ${Math.round(timeoutMs / 1000)}s.`,
          504
        )
      );
    }, timeoutMs);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function classifyFirecrawlError(err: unknown, context: string): FirecrawlError {
  if (err instanceof FirecrawlError) {
    return err;
  }

  const rawMsg = err instanceof Error ? err.message : String(err || "Unknown error");
  const status =
    typeof (err as { statusCode?: number; status?: number })?.statusCode === "number"
      ? (err as { statusCode: number }).statusCode
      : typeof (err as { status?: number })?.status === "number"
      ? (err as { status: number }).status
      : undefined;

  if (status === 401 || status === 403 || /unauthorized|invalid api key/i.test(rawMsg)) {
    return new FirecrawlError(
      "UNAUTHORIZED",
      "Firecrawl authentication failed. Verify the server FIRECRAWL_API_KEY.",
      401
    );
  }

  if (status === 402 || /payment required|credit|insufficient/i.test(rawMsg)) {
    return new FirecrawlError(
      "CREDIT_EXHAUSTED",
      "Firecrawl credits are exhausted. Please check your Firecrawl plan usage.",
      402
    );
  }

  if (status === 429 || /rate limit|too many requests/i.test(rawMsg)) {
    return new FirecrawlError(
      "RATE_LIMITED",
      "Firecrawl rate limit reached. Please retry shortly.",
      429
    );
  }

  if (/timeout|timed out|abort/i.test(rawMsg)) {
    return new FirecrawlError(
      "TIMEOUT",
      `Firecrawl ${context} timed out. Please retry.`,
      504
    );
  }

  console.error(`Firecrawl ${context} failed:`, rawMsg);
  return new FirecrawlError(
    "UPSTREAM_ERROR",
    `Firecrawl ${context} could not be completed. Please retry.`,
    status || 502
  );
}

function validateUrlOrThrow(rawUrl: string, label = "Website URL"): string {
  try {
    return assertSafeExternalUrl(rawUrl, label);
  } catch (err) {
    throw new FirecrawlError(
      "INVALID_URL",
      err instanceof Error ? err.message : `Invalid ${label}.`,
      400
    );
  }
}

/**
 * Executes live web search via Firecrawl Search API with optional markdown scraping.
 * Never fabricates fake sources if Firecrawl fails or returns no results.
 */
export async function searchLiveWeb(
  query: string,
  options: { limit?: number; scrapeContent?: boolean } = {}
): Promise<{
  success: boolean;
  data: LiveWebSearchResult[];
  source: "firecrawl";
  error?: string;
}> {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    return { success: false, data: [], source: "firecrawl", error: "Search query is required." };
  }

  const client = getFirecrawlClient();
  const limit = Math.min(
    Math.max(1, options.limit ?? 6),
    FIRECRAWL_LIMITS.MAX_SEARCH_RESULTS
  );

  try {
    const searchOptions: Record<string, unknown> = { limit };
    if (options.scrapeContent !== false) {
      searchOptions.scrapeOptions = { formats: ["markdown"] };
    }

    const response = await withTimeout(
      client.search(cleanQuery, searchOptions as Parameters<Firecrawl["search"]>[1]),
      FIRECRAWL_LIMITS.SEARCH_TIMEOUT_MS,
      "web search"
    );

    const rawItems = ((response as { web?: unknown[]; data?: unknown[] })?.web ||
      (response as { data?: unknown[] })?.data ||
      []) as Array<Record<string, unknown>>;

    const mappedResults: LiveWebSearchResult[] = [];
    for (const item of rawItems) {
      const metadata = (item.metadata || {}) as Record<string, unknown>;
      const rawUrl = String(item.url || metadata.sourceURL || "").trim();
      if (!rawUrl) continue;

      let safeUrl: string;
      try {
        safeUrl = assertSafeExternalUrl(rawUrl, "Source URL");
      } catch {
        continue;
      }

      const markdownRaw = typeof item.markdown === "string" ? item.markdown.trim() : "";
      const description =
        String(
          item.description ||
            item.snippet ||
            metadata.description ||
            markdownRaw.slice(0, 280) ||
            ""
        ).trim();

      mappedResults.push({
        title: String(item.title || metadata.title || safeUrl).trim(),
        url: safeUrl,
        description,
        markdown: markdownRaw
          ? markdownRaw.slice(0, FIRECRAWL_LIMITS.MAX_MARKDOWN_CHARS_PER_PAGE)
          : undefined,
      });
    }

    return {
      success: true,
      data: mappedResults,
      source: "firecrawl",
    };
  } catch (err) {
    throw classifyFirecrawlError(err, "web search");
  }
}

/**
 * Scrapes a single SSRF-validated external URL with Firecrawl and extracts
 * markdown, links, and metadata.
 */
export async function scrapeWebsitePage(rawUrl: string): Promise<ScrapedPageResult> {
  const safeUrl = validateUrlOrThrow(rawUrl, "Page URL");
  const client = getFirecrawlClient();

  try {
    const response = await withTimeout(
      client.scrape(safeUrl, { formats: ["markdown", "links"] }),
      FIRECRAWL_LIMITS.SCRAPE_TIMEOUT_MS,
      "page scrape"
    );

    const record = ((response as { data?: Record<string, unknown> })?.data ||
      response ||
      {}) as Record<string, unknown>;
    const metadata = (record.metadata || {}) as Record<string, unknown>;
    const markdown =
      typeof record.markdown === "string"
        ? record.markdown.slice(0, FIRECRAWL_LIMITS.MAX_MARKDOWN_CHARS_PER_PAGE)
        : "";
    const links = Array.isArray(record.links)
      ? record.links.filter((l): l is string => typeof l === "string")
      : [];

    return {
      url: safeUrl,
      title: String(metadata.title || metadata.ogTitle || safeUrl).trim(),
      description: String(metadata.description || metadata.ogDescription || "").trim(),
      markdown,
      links,
      metadata,
    };
  } catch (err) {
    throw classifyFirecrawlError(err, "page scrape");
  }
}

const PRIORITY_PATH_PATTERNS = [
  /\/(features|product|platform|capabilities)\b/i,
  /\/(pricing|plans)\b/i,
  /\/(about|company|mission)\b/i,
  /\/(docs|documentation|guides)\b/i,
  /\/(integrations|solutions|use-cases)\b/i,
  /\/(blog|resources)\b/i,
];

function selectPriorityInternalUrls(
  rootUrl: string,
  candidateUrls: string[],
  maxAdditional: number
): string[] {
  let rootHost: string;
  try {
    rootHost = new URL(rootUrl).hostname.toLowerCase();
  } catch {
    return [];
  }

  const normalizedRoot = rootUrl.replace(/\/+$/, "");
  const seen = new Set<string>([normalizedRoot]);
  const validSameOrigin: string[] = [];

  for (const raw of candidateUrls) {
    try {
      const safe = assertSafeExternalUrl(raw, "Discovered URL");
      const parsed = new URL(safe);
      if (parsed.hostname.toLowerCase() !== rootHost) continue;
      if (/\.(png|jpg|jpeg|gif|svg|webp|pdf|zip|xml|json|css|js|ico)$/i.test(parsed.pathname)) {
        continue;
      }
      const clean = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
      if (seen.has(clean)) continue;
      seen.add(clean);
      validSameOrigin.push(clean);
    } catch {
      continue;
    }
  }

  const scored = validSameOrigin.map((url) => {
    const pathname = new URL(url).pathname;
    const priorityIdx = PRIORITY_PATH_PATTERNS.findIndex((re) => re.test(pathname));
    const depth = pathname.split("/").filter(Boolean).length;
    const score = (priorityIdx >= 0 ? 100 - priorityIdx * 10 : 20) - depth * 5;
    return { url, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxAdditional).map((s) => s.url);
}

/**
 * Crawls a user-supplied website with strict page limits (max 5 pages) and SSRF protection:
 * 1. Scrapes the root page (markdown, links, metadata).
 * 2. Maps the site URLs via Firecrawl Map API (up to 25 URLs).
 * 3. Scrapes up to (maxPages - 1) priority same-origin pages in parallel.
 */
export async function crawlWebsiteContext(
  rawUrl: string,
  options: { maxPages?: number } = {}
): Promise<WebsiteCrawlResult> {
  const rootUrl = validateUrlOrThrow(rawUrl, "Website URL");
  const client = getFirecrawlClient();
  const maxPages = Math.min(
    Math.max(1, options.maxPages ?? FIRECRAWL_LIMITS.MAX_CRAWL_PAGES),
    FIRECRAWL_LIMITS.MAX_CRAWL_PAGES
  );

  // 1. Scrape homepage first
  const rootPage = await scrapeWebsitePage(rootUrl);

  // 2. Discover site structure URLs via Firecrawl Map (bounded, non-fatal if map fails)
  let mappedUrls: string[] = [];
  try {
    const mapRes = await withTimeout(
      client.map(rootUrl, { limit: FIRECRAWL_LIMITS.MAX_MAP_URLS }),
      15000,
      "site map"
    );
    const rawLinks = ((mapRes as { links?: unknown[]; data?: { links?: unknown[] } })?.links ||
      (mapRes as { data?: { links?: unknown[] } })?.data?.links ||
      []) as unknown[];

    mappedUrls = rawLinks
      .map((entry) =>
        typeof entry === "string"
          ? entry
          : typeof (entry as { url?: string })?.url === "string"
          ? (entry as { url: string }).url
          : ""
      )
      .filter(Boolean);
  } catch (mapErr) {
    console.warn("Firecrawl map fallback to homepage links:", (mapErr as Error)?.message);
  }

  const allDiscovered = Array.from(new Set([...mappedUrls, ...rootPage.links]));
  const additionalUrls =
    maxPages > 1 ? selectPriorityInternalUrls(rootUrl, allDiscovered, maxPages - 1) : [];

  // 3. Scrape priority internal pages in parallel (non-fatal per subpage)
  const subpageResults = await Promise.allSettled(
    additionalUrls.map((url) => scrapeWebsitePage(url))
  );

  const pages: ScrapedPageResult[] = [rootPage];
  for (const res of subpageResults) {
    if (res.status === "fulfilled" && res.value.markdown.length > 40) {
      pages.push(res.value);
    }
  }

  const combinedMarkdown = pages
    .map(
      (p, idx) =>
        `### PAGE ${idx + 1}: ${p.title} (${p.url})\n${
          p.description ? `Meta Description: ${p.description}\n` : ""
        }${p.markdown.slice(0, 2600)}`
    )
    .join("\n\n---\n\n")
    .slice(0, 12000);

  return {
    rootUrl,
    pages,
    discoveredUrls: allDiscovered.slice(0, FIRECRAWL_LIMITS.MAX_MAP_URLS),
    combinedMarkdown,
    crawledPagesCount: pages.length,
    crawledAt: new Date().toISOString(),
  };
}
