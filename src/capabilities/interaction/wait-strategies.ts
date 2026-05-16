import type { Page } from 'playwright';

export type WaitStrategy =
  | 'smart_wait'
  | 'wait_for_stability'
  | 'wait_for_navigation'
  | 'wait_for_element'
  | 'fixed_window';

export interface WaitOptions {
  timeout?: number;
  interval?: number;
  elementSelector?: string;
  urlPattern?: string;
  fixedDuration?: number;
}

export async function executeWaitStrategy(
  page: Page,
  strategy: WaitStrategy,
  options?: WaitOptions
): Promise<void> {
  const timeout = options?.timeout ?? 1500;
  const interval = options?.interval ?? 100;

  switch (strategy) {
    case 'smart_wait':
      await smartWait(page, timeout, interval);
      break;
    case 'wait_for_stability':
      await waitForStability(page, timeout, interval);
      break;
    case 'wait_for_navigation':
      await waitForNavigation(page, timeout, options?.urlPattern);
      break;
    case 'wait_for_element':
      await waitForElement(page, timeout, options?.elementSelector);
      break;
    case 'fixed_window':
      await fixedWindow(options?.fixedDuration ?? timeout);
      break;
  }
}

async function smartWait(page: Page, timeout: number, interval: number): Promise<void> {
  const startTime = Date.now();
  let previousSnapshot = '';
  let stableCount = 0;

  while (Date.now() - startTime < timeout) {
    const currentSnapshot = await page.evaluate(() => {
      return document.querySelectorAll('*').length.toString();
    });

    if (currentSnapshot !== previousSnapshot) {
      previousSnapshot = currentSnapshot;
      stableCount = 0;
      const extendedTimeout = Math.min(timeout + 1000, 3000);
      while (Date.now() - startTime < extendedTimeout) {
        const nextSnapshot = await page.evaluate(() => {
          return document.querySelectorAll('*').length.toString();
        });
        if (nextSnapshot === currentSnapshot) {
          stableCount++;
          if (stableCount >= 3) return;
        } else {
          stableCount = 0;
          previousSnapshot = nextSnapshot;
        }
        await new Promise((r) => setTimeout(r, interval));
      }
    }

    await new Promise((r) => setTimeout(r, interval));
  }
}

async function waitForStability(page: Page, timeout: number, interval: number): Promise<void> {
  const startTime = Date.now();
  let stableCount = 0;

  while (Date.now() - startTime < timeout) {
    const mutationCount = await page.evaluate(() => {
      return document.querySelectorAll('*').length;
    });

    const pendingRequests = await page.evaluate(() => {
      return (window as any).__pendingRequestCount ?? 0;
    });

    if (pendingRequests === 0) {
      stableCount++;
      if (stableCount >= 3) return;
    } else {
      stableCount = 0;
    }

    await new Promise((r) => setTimeout(r, interval));
  }
}

async function waitForNavigation(page: Page, timeout: number, urlPattern?: string): Promise<void> {
  const startTime = Date.now();
  const initialUrl = page.url();

  while (Date.now() - startTime < timeout) {
    const currentUrl = page.url();
    if (currentUrl !== initialUrl) {
      if (!urlPattern) return;
      if (new RegExp(urlPattern).test(currentUrl)) return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function waitForElement(page: Page, timeout: number, elementSelector?: string): Promise<void> {
  if (!elementSelector) return;

  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    const exists = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }, elementSelector);

    if (exists) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function fixedWindow(duration: number): Promise<void> {
  await new Promise((r) => setTimeout(r, duration));
}
