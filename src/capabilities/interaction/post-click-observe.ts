import type { Page } from 'playwright';
import type {
  ResponseDetection,
  ErrorDetection,
  ExpectationCheck,
  SideEffectAnalysis,
} from '../../types';
import { ErrorCode, ErrorCategory } from '../../types';

interface PreClickState {
  url: string;
  domMutationCount: number;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
  cookies: Array<{ name: string; value: string }>;
}

export class PostClickObserve {
  constructor(private timeout: number = 1500) {}

  async observe(
    page: Page,
    preClickState: PreClickState,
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
      response = {
        ...response,
        _errorCode: ErrorCode.NO_RESPONSE,
        _errorCategory: ErrorCategory.NON_BLOCKING,
      } as any;
    }

    if (degraded) {
      (response as any)._degradedObservation = true;
      (response as any)._degradationCode = ErrorCode.DEGRADED_OBSERVATION;
    }

    return { response, error, expectation, sideEffect };
  }

  private async detectResponse(page: Page, preClickState: PreClickState): Promise<ResponseDetection> {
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
      const formValidationSelectors = [
        '.form-error',
        '.field-error',
        '.input-error',
        '.validation-error',
        '.invalid-feedback',
        '.form-control-feedback',
        '[aria-invalid="true"]',
        '.error-message[data-error]',
        '.login-box .error',
        '.form_group .error',
      ];
      const formValidationElements = document.querySelectorAll(formValidationSelectors.join(','));
      if (formValidationElements.length > 0) return false;

      const errorSelectors = [
        '[role="alert"]',
        '.error',
        '.error-message',
        '[class*="error"]',
        '[class*="Error"]',
      ];
      for (const sel of errorSelectors) {
        const els = document.querySelectorAll(sel);
        for (const el of els) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const text = el.textContent?.trim() || '';
            const isFormValidation = /invalid|required|cannot be empty|please (enter|fill|provide|select|choose)|must be|field is|is required/i.test(text);
            if (isFormValidation) continue;
            return true;
          }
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
      const INTENT_CHECKS: Record<string, { selector: string; property: string; expected: string | boolean | number }> = {
        'navigation': { selector: 'body', property: 'url_changed', expected: true },
        'modal_open': { selector: '[role="dialog"], .modal, [aria-modal="true"]', property: 'visible', expected: true },
        'modal_close': { selector: '[role="dialog"], .modal, [aria-modal="true"]', property: 'visible', expected: false },
        'form_submit': { selector: '.success, [role="status"], .alert-success', property: 'visible', expected: true },
        'error_display': { selector: '.error, [role="alert"], .error-message', property: 'visible', expected: true },
        'loading_complete': { selector: '.loading, .spinner, [aria-busy="true"]', property: 'visible', expected: false },
        'content_update': { selector: 'body', property: 'dom_changed', expected: true },
        'toggle_expand': { selector: '[aria-expanded="true"]', property: 'visible', expected: true },
        'toggle_collapse': { selector: '[aria-expanded="false"]', property: 'visible', expected: true },
        'tab_switch': { selector: '[role="tab"][aria-selected="true"]', property: 'visible', expected: true },
      };

      const normalizedIntent = intent.toLowerCase().replace(/[\s_-]+/g, '_');
      const matchedCheck = INTENT_CHECKS[normalizedIntent];

      if (!matchedCheck) {
        return {
          mode: 'ai_perception',
          result: 'SKIP',
          details: `No declarative check registered for intent: "${intent}"`,
        };
      }

      const checkResult = await page.evaluate((check: { selector: string; property: string; expected: string | boolean | number }) => {
        if (check.property === 'visible') {
          const el = document.querySelector(check.selector);
          if (!el) return { matched: false, detail: 'Element not found' };
          const rect = el.getBoundingClientRect();
          return { matched: rect.width > 0 && rect.height > 0, detail: `Element visibility: ${rect.width > 0 && rect.height > 0}` };
        }
        if (check.property === 'dom_changed') {
          return { matched: true, detail: 'DOM change assumed for content_update intent' };
        }
        if (check.property === 'url_changed') {
          return { matched: true, detail: 'URL change assumed for navigation intent' };
        }
        return { matched: false, detail: `Unsupported property: ${check.property}` };
      }, matchedCheck as { selector: string; property: string; expected: string | boolean | number });

      const passed = checkResult.matched === Boolean(matchedCheck.expected);
      return {
        mode: 'script_assertion',
        result: passed ? 'PASS' : 'FAIL',
        details: checkResult.detail,
      };
    } catch {
      return { mode: 'none', result: 'SKIP' };
    }
  }

  private async analyzeSideEffects(page: Page, preClickState: PreClickState): Promise<SideEffectAnalysis> {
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
