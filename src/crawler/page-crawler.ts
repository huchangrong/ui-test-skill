import type { Page, BrowserContext } from 'playwright';

export interface DiscoveredPage {
  url: string;
  title: string;
  depth: number;
  source: 'link' | 'sitemap' | 'initial';
  parentUrl?: string;
}

export interface CrawlerConfig {
  maxPages: number;
  maxDepth: number;
  timeout: number;
  excludePatterns: string[];
  includePatterns: string[];
  sameOriginOnly: boolean;
  followRedirects: boolean;
}

const DEFAULT_CONFIG: CrawlerConfig = {
  maxPages: 50,
  maxDepth: 3,
  timeout: 15000,
  excludePatterns: [
    '/logout',
    '/signout',
    '/auth/logout',
    '/api/',
    '/download',
    '.pdf',
    '.zip',
    '.exe',
    '.dmg',
    '.pkg',
    'mailto:',
    'tel:',
    'javascript:',
    '#',
  ],
  includePatterns: [],
  sameOriginOnly: true,
  followRedirects: true,
};

function shouldExclude(url: string, patterns: string[]): boolean {
  const urlLower = url.toLowerCase();
  for (const pattern of patterns) {
    if (urlLower.includes(pattern.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function normalizeUrl(url: string, baseUrl: string): string | null {
  try {
    const parsed = new URL(url, baseUrl);
    parsed.hash = '';
    return parsed.href;
  } catch {
    return null;
  }
}

function isSameOrigin(url: string, baseUrl: string): boolean {
  try {
    const parsedUrl = new URL(url);
    const parsedBase = new URL(baseUrl);
    return parsedUrl.origin === parsedBase.origin;
  } catch {
    return false;
  }
}

export class PageCrawler {
  private config: CrawlerConfig;
  private visited: Set<string> = new Set();
  private queue: Array<{ url: string; depth: number; parentUrl?: string }> = [];
  private discovered: DiscoveredPage[] = [];

  constructor(config: Partial<CrawlerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async crawl(page: Page, startUrl: string): Promise<DiscoveredPage[]> {
    this.visited.clear();
    this.queue = [];
    this.discovered = [];

    const normalizedStart = normalizeUrl(startUrl, startUrl);
    if (!normalizedStart) {
      return [];
    }

    this.queue.push({ url: normalizedStart, depth: 0 });

    while (this.queue.length > 0 && this.discovered.length < this.config.maxPages) {
      const item = this.queue.shift()!;
      
      if (this.visited.has(item.url)) continue;
      if (shouldExclude(item.url, this.config.excludePatterns)) continue;
      
      this.visited.add(item.url);

      try {
        const discoveredPage = await this.crawlPage(page, item.url, item.depth, item.parentUrl);
        if (discoveredPage) {
          this.discovered.push(discoveredPage);

          if (item.depth < this.config.maxDepth) {
            const links = await this.extractLinks(page);
            for (const link of links) {
              if (!this.visited.has(link) && this.discovered.length < this.config.maxPages) {
                if (this.config.sameOriginOnly && !isSameOrigin(link, startUrl)) continue;
                if (shouldExclude(link, this.config.excludePatterns)) continue;
                this.queue.push({ url: link, depth: item.depth + 1, parentUrl: item.url });
              }
            }
          }
        }
      } catch (error) {
        console.error(`[crawler] Error crawling ${item.url}:`, error);
      }
    }

    return this.discovered;
  }

  private async crawlPage(
    page: Page,
    url: string,
    depth: number,
    parentUrl?: string
  ): Promise<DiscoveredPage | null> {
    try {
      const response = await page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: this.config.timeout,
      });

      if (!response) return null;

      const status = response.status();
      if (status >= 400) {
        console.log(`[crawler] Skipping ${url} (status ${status})`);
        return null;
      }

      await page.waitForTimeout(500);

      const title = await page.title();

      return {
        url,
        title,
        depth,
        source: depth === 0 ? 'initial' : 'link',
        parentUrl,
      };
    } catch (error) {
      return null;
    }
  }

  private async extractLinks(page: Page): Promise<string[]> {
    try {
      const links = await page.evaluate(() => {
        const results: string[] = [];
        const seen = new Set<string>();
        
        const elements = document.querySelectorAll('a[href], area[href]');
        
        for (const el of elements) {
          const href = el.getAttribute('href');
          if (!href) continue;
          
          try {
            const url = new URL(href, window.location.href);
            url.hash = '';
            
            const hrefNormalized = url.href;
            if (!seen.has(hrefNormalized)) {
              seen.add(hrefNormalized);
              results.push(hrefNormalized);
            }
          } catch {}
        }
        
        return results;
      });

      return links;
    } catch {
      return [];
    }
  }

  getStats(): { visited: number; discovered: number; queued: number } {
    return {
      visited: this.visited.size,
      discovered: this.discovered.length,
      queued: this.queue.length,
    };
  }
}

export async function discoverPages(
  page: Page,
  startUrl: string,
  config?: Partial<CrawlerConfig>
): Promise<DiscoveredPage[]> {
  const crawler = new PageCrawler(config);
  return crawler.crawl(page, startUrl);
}
