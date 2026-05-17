import { Page } from 'playwright';

export interface ConsoleEntry {
  type: 'error' | 'warning';
  message: string;
  source?: string;
  line?: number;
  column?: number;
  timestamp: number;
}

export interface ConsoleErrorsReport {
  url: string;
  errors: ConsoleEntry[];
  error_count: number;
  warning_count: number;
  timestamp: string;
}

const SELF_INJECTED_PATTERNS = [
  'cdnjs.cloudflare.com/axe-core',
  'axe.min.js',
  'playwright',
];

function isSelfInjectedError(message: string): boolean {
  return SELF_INJECTED_PATTERNS.some(pattern => message.includes(pattern));
}

export async function checkConsoleErrors(page: Page, options?: { reload?: boolean }): Promise<ConsoleErrorsReport> {
  const entries: ConsoleEntry[] = [];
  const shouldReload = options?.reload ?? false;

  const consoleHandler = (msg: any) => {
    const type = msg.type();
    if (type === 'error' || type === 'warning') {
      const message = msg.text();
      if (isSelfInjectedError(message)) {
        return;
      }
      const location = msg.location();
      entries.push({
        type: type as 'error' | 'warning',
        message,
        source: location.url,
        line: location.lineNumber,
        column: location.columnNumber,
        timestamp: Date.now(),
      });
    }
  };

  const errorHandler = (error: Error) => {
    if (isSelfInjectedError(error.message)) {
      return;
    }
    entries.push({
      type: 'error',
      message: error.message,
      source: error.stack?.split('\n')[1]?.trim(),
      timestamp: Date.now(),
    });
  };

  page.on('console', consoleHandler);
  page.on('pageerror', errorHandler);

  try {
    if (shouldReload) {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 10000 });
      await page.waitForTimeout(3000);
    } else {
      await page.waitForTimeout(2000);
    }
  } catch {
  } finally {
    page.off('console', consoleHandler);
    page.off('pageerror', errorHandler);
  }

  return {
    url: page.url(),
    errors: entries,
    error_count: entries.filter((e) => e.type === 'error').length,
    warning_count: entries.filter((e) => e.type === 'warning').length,
    timestamp: new Date().toISOString(),
  };
}
