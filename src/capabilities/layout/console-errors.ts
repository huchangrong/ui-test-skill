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

export async function checkConsoleErrors(page: Page): Promise<ConsoleErrorsReport> {
  const entries: ConsoleEntry[] = [];

  page.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error' || type === 'warning') {
      const location = msg.location();
      entries.push({
        type: type as 'error' | 'warning',
        message: msg.text(),
        source: location.url,
        line: location.lineNumber,
        column: location.columnNumber,
        timestamp: Date.now(),
      });
    }
  });

  page.on('pageerror', (error) => {
    entries.push({
      type: 'error',
      message: error.message,
      source: error.stack?.split('\n')[1]?.trim(),
      timestamp: Date.now(),
    });
  });

  await page.reload({ waitUntil: 'networkidle' });

  return {
    url: page.url(),
    errors: entries,
    error_count: entries.filter((e) => e.type === 'error').length,
    warning_count: entries.filter((e) => e.type === 'warning').length,
    timestamp: new Date().toISOString(),
  };
}
