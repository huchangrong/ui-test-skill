import { chromium, webkit, firefox, type Page } from 'playwright';

export interface BrowserTestResult {
  browser: string;
  screenshot_path: string;
  logs: string[];
  errors: string[];
  passed: boolean;
}

export interface CrossBrowserResult {
  url: string;
  results: BrowserTestResult[];
  consistency_score: number;
  timestamp: string;
}

export async function crossBrowserCheck(
  url: string,
  browsers: string[],
  testScript: (page: Page) => Promise<void>
): Promise<CrossBrowserResult> {
  const browserLaunchers: Record<string, typeof chromium> = {
    chromium,
    webkit,
    firefox,
  };

  const browserPromises = browsers.map(async (browserName): Promise<BrowserTestResult> => {
    const launcher = browserLaunchers[browserName];
    if (!launcher) {
      return {
        browser: browserName,
        screenshot_path: '',
        logs: [],
        errors: [`Unsupported browser: ${browserName}`],
        passed: false,
      };
    }

    const logs: string[] = [];
    const errors: string[] = [];
    let passed = true;
    let screenshotPath = '';

    try {
      const browser = await launcher.launch({ headless: true });
      try {
        const context = await browser.newContext();
        const page = await context.newPage();

        page.on('console', (msg) => {
          logs.push(`[${msg.type()}] ${msg.text()}`);
        });
        page.on('pageerror', (err) => {
          errors.push(err.message);
        });

        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
        await testScript(page);

        screenshotPath = `screenshots/cross-browser-${browserName}-${Date.now()}.png`;
        await page.screenshot({ path: screenshotPath, fullPage: true });

        await context.close();
      } finally {
        await browser.close();
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
      passed = false;
    }

    return {
      browser: browserName,
      screenshot_path: screenshotPath,
      logs,
      errors,
      passed,
    };
  });

  const settled = await Promise.allSettled(browserPromises);
  const results: BrowserTestResult[] = settled.map((r, i) => {
    if (r.status === 'fulfilled') return r.value;
    return {
      browser: browsers[i],
      screenshot_path: '',
      logs: [],
      errors: [r.reason instanceof Error ? r.reason.message : String(r.reason)],
      passed: false,
    };
  });

  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  const consistencyScore = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;

  return {
    url,
    results,
    consistency_score: consistencyScore,
    timestamp: new Date().toISOString(),
  };
}
