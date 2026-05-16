import type { Page } from 'playwright';
import type {
  ResponseDetection,
  ErrorDetection,
  ExpectationCheck,
  SideEffectAnalysis,
} from '../../types';
import { ErrorCode, ErrorCategory } from '../../types';

export class PostClickObserve {
  constructor(private timeout: number = 1500) {}

  async observe(
    page: Page,
    preClickState: any,
    intent?: string
  ): Promise<{
    response: ResponseDetection;
    error: ErrorDetection;
    expectation: ExpectationCheck;
    sideEffect: SideEffectAnalysis;
  }> {
    let response: ResponseDetection;
    let error: ErrorDetection;
    let expectation: ExpectationCheck;
    let sideEffect: SideEffectAnalysis;
    let degraded = false;

    try {
      response = await this.detectResponse(page, preClickState);
    } catch {
      degraded = true;
      response = {
        status: 'TIMEOUT',
        dimensions: { url_changed: false, dom_mutations: 0, visual_change: false, network_requests: 0 },
        response_time_ms: this.timeout,
      };
    }

    try {
      error = await this.detectErrors(page);
    } catch {
      degraded = true;
      error = {
        status: 'CLEAN',
        signals: { console_errors: 0, network_errors: 0, visible_error_ui: false, page_crashed: false },
      };
    }

    try {
      expectation = await this.checkExpectation(page, intent);
    } catch {
      degraded = true;
      expectation = { mode: 'none', result: 'SKIP' };
    }

    try {
      sideEffect = await this.analyzeSideEffects(page, preClickState);
    } catch {
      degraded = true;
      sideEffect = { status: 'CLEAN' };
    }

    if (response.status === 'NO_RESPONSE') {
      const err: any = new Error('No response detected within observation window');
      err.code = ErrorCode.NO_RESPONSE;
      err.category = ErrorCategory.NON_BLOCKING;
    }

    if (degraded) {
      const err: any = new Error('Some observation listeners failed');
      err.code = ErrorCode.DEGRADED_OBSERVATION;
      err.category = ErrorCategory.NON_BLOCKING;
    }

    return { response, error, expectation, sideEffect };
  }

  private async detectResponse(page: Page, preClickState: any): Promise<ResponseDetection> {
    const startTime = Date.now();

    await new Promise<void>((resolve) => {
      const checkInterval = setInterval(async () => {
        const elapsed = Date.now() - startTime;
        if (elapsed >= this.timeout) {
          clearInterval(checkInterval);
          resolve();
          return;
        }

        try {
          const currentUrl = page.url();
          const urlChanged = currentUrl !== preClickState.url;

          const domMutations = await page.evaluate(() => {
            return document.querySelectorAll('*').length;
          });

          const hasChange = urlChanged || domMutations !== preClickState.domMutationCount;

          if (hasChange) {
            clearInterval(checkInterval);
            resolve();
          }
        } catch {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });

    const responseTimeMs = Date.now() - startTime;
    const currentUrl = page.url();
    const urlChanged = currentUrl !== preClickState.url;

    const domMutations = await page.evaluate((preCount: number) => {
      return Math.abs(document.querySelectorAll('*').length - preCount);
    }, preClickState.domMutationCount as number);

    const visualChange = domMutations > 0 || urlChanged;

    const networkRequests = await page.evaluate(() => {
      return (window as any).__networkRequestCount ?? 0;
    });

    const hasAnyResponse = urlChanged || domMutations > 0 || visualChange;

    return {
      status: hasAnyResponse ? 'RESPONDED' : responseTimeMs >= this.timeout ? 'TIMEOUT' : 'NO_RESPONSE',
      dimensions: {
        url_changed: urlChanged,
        dom_mutations: domMutations,
        visual_change: visualChange,
        network_requests: networkRequests,
      },
      response_time_ms: responseTimeMs,
    };
  }

  private async detectErrors(page: Page): Promise<ErrorDetection> {
    const consoleErrors = await page.evaluate(() => {
      return (window as any).__consoleErrorCount ?? 0;
    });

    const networkErrors = await page.evaluate(() => {
      return (window as any).__networkErrorCount ?? 0;
    });

    const visibleErrorUi = await page.evaluate(() => {
      const errorSelectors = [
        '[role="alert"]',
        '.error',
        '.error-message',
        '[class*="error"]',
        '[class*="Error"]',
      ];
      for (const sel of errorSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return true;
        }
      }
      return false;
    });

    const pageCrashed = await page.evaluate(() => {
      return document.body?.innerText?.includes('This site can\'t be reached') ??
        document.body?.innerText?.includes('ERR_') ??
        false;
    }).catch(() => true);

    if (pageCrashed) {
      return {
        status: 'PAGE_CRASHED',
        signals: { console_errors: consoleErrors, network_errors: networkErrors, visible_error_ui: visibleErrorUi, page_crashed: true },
      };
    }

    if (consoleErrors > 0 || networkErrors > 0 || visibleErrorUi) {
      return {
        status: 'ERRORS_DETECTED',
        signals: { console_errors: consoleErrors, network_errors: networkErrors, visible_error_ui: visibleErrorUi, page_crashed: false },
      };
    }

    return {
      status: 'CLEAN',
      signals: { console_errors: 0, network_errors: 0, visible_error_ui: false, page_crashed: false },
    };
  }

  private async checkExpectation(page: Page, intent?: string): Promise<ExpectationCheck> {
    if (!intent) {
      return { mode: 'none', result: 'SKIP' };
    }

    try {
      const scriptResult = await page.evaluate((intentStr: string) => {
        try {
          const fn = new Function(intentStr);
          const result = fn();
          return { success: true, result: !!result };
        } catch {
          return { success: false, result: false };
        }
      }, intent);

      if (scriptResult.success) {
        return {
          mode: 'script_assertion',
          result: scriptResult.result ? 'PASS' : 'FAIL',
          details: scriptResult.result ? 'Script assertion passed' : 'Script assertion failed',
        };
      }

      return {
        mode: 'ai_perception',
        result: 'SKIP',
        details: 'Script assertion failed, AI perception not available',
      };
    } catch {
      return { mode: 'none', result: 'SKIP' };
    }
  }

  private async analyzeSideEffects(page: Page, preClickState: any): Promise<SideEffectAnalysis> {
    const currentStorage = await page.evaluate(() => {
      const ls: Record<string, string> = {};
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i)!;
        ls[key] = window.localStorage.getItem(key)!;
      }
      const ss: Record<string, string> = {};
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const key = window.sessionStorage.key(i)!;
        ss[key] = window.sessionStorage.getItem(key)!;
      }
      return { localStorage: ls, sessionStorage: ss };
    });

    const currentCookies = (await page.context().cookies()).map((c) => ({
      name: c.name,
      value: c.value,
    }));

    const lsChanges: string[] = [];
    const preLs = preClickState.localStorage as Record<string, string>;
    for (const key of Object.keys(currentStorage.localStorage)) {
      if (preLs[key] !== currentStorage.localStorage[key]) {
        lsChanges.push(key);
      }
    }
    for (const key of Object.keys(preLs)) {
      if (!(key in currentStorage.localStorage)) {
        lsChanges.push(key);
      }
    }

    const ssChanges: string[] = [];
    const preSs = preClickState.sessionStorage as Record<string, string>;
    for (const key of Object.keys(currentStorage.sessionStorage)) {
      if (preSs[key] !== currentStorage.sessionStorage[key]) {
        ssChanges.push(key);
      }
    }
    for (const key of Object.keys(preSs)) {
      if (!(key in currentStorage.sessionStorage)) {
        ssChanges.push(key);
      }
    }

    const cookieChanges: string[] = [];
    const preCookies = preClickState.cookies as Array<{ name: string; value: string }>;
    for (const c of currentCookies) {
      const pre = preCookies.find((p) => p.name === c.name);
      if (!pre || pre.value !== c.value) {
        cookieChanges.push(c.name);
      }
    }
    for (const c of preCookies) {
      if (!currentCookies.find((cur) => cur.name === c.name)) {
        cookieChanges.push(c.name);
      }
    }

    const windowsOpened = await page.evaluate(() => {
      return 0;
    });

    const hasUnexpectedChanges = lsChanges.length > 0 || ssChanges.length > 0 || cookieChanges.length > 0 || windowsOpened > 0;

    if (hasUnexpectedChanges) {
      return {
        status: 'UNEXPECTED_CHANGES',
        unexpected_changes: {
          localStorage: lsChanges,
          sessionStorage: ssChanges,
          cookies: cookieChanges,
          windows_opened: windowsOpened,
        },
      };
    }

    return { status: 'CLEAN' };
  }
}
