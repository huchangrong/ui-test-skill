import type { Page } from 'playwright';
import type {
  PreClickValidation,
  ResponseDetection,
  ErrorDetection,
  ExpectationCheck,
  SideEffectAnalysis,
  ClickEffectReport,
} from '../../types';
import { PreClickCheck } from './pre-click-check';
import { PostClickObserve } from './post-click-observe';
import { v4 as uuidv4 } from 'uuid';

export class ClickObserver {
  private preClickCheck: PreClickCheck;
  private postClickObserve: PostClickObserve;
  private dimensions: number[];
  private timeout: number;

  constructor(
    private page: Page,
    private config?: { dimensions?: number[]; timeout?: number }
  ) {
    this.dimensions = config?.dimensions ?? [1, 2, 3, 4, 5, 7, 9];
    this.timeout = config?.timeout ?? 1500;
    this.preClickCheck = new PreClickCheck();
    this.postClickObserve = new PostClickObserve(this.timeout);
  }

  async observeClickEffect(selector: string, intent?: string): Promise<ClickEffectReport> {
    const clickId = this.generateClickId();
    const timestamp = Date.now();
    let preClickValidation: PreClickValidation | undefined;
    let response: ResponseDetection | undefined;
    let error: ErrorDetection | undefined;
    let expectation: ExpectationCheck | undefined;
    let sideEffect: SideEffectAnalysis | undefined;
    let clickError: Error | undefined;

    const preClickDimensions = [4, 5, 9];
    const postClickDimensions = [1, 2, 3, 7];

    const startTime = Date.now();
    
    if (this.dimensions.some((d) => preClickDimensions.includes(d))) {
      try {
        preClickValidation = await Promise.race([
          this.preClickCheck.check(selector, this.page),
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error('Pre-click timeout')), 3000)
          )
        ]);
      } catch (e: any) {
        clickError = e.message?.includes('timeout') ? undefined : e;
      }
    }

    if (clickError) {
      return {
        click_id: clickId,
        timestamp,
        selector,
        intent,
        pre_click_validation: preClickValidation,
        aggregate_status: 'ERROR',
      };
    }

    const preClickState = await this.capturePreClickState();

    try {
      await this.page.click(selector);
    } catch (e: any) {
      clickError = e;
    }

    if (this.dimensions.some((d) => postClickDimensions.includes(d))) {
      try {
        const postResult = await this.postClickObserve.observe(this.page, preClickState, intent);
        response = postResult.response;
        error = postResult.error;
        expectation = postResult.expectation;
        sideEffect = postResult.sideEffect;
      } catch {
        return {
          click_id: clickId,
          timestamp,
          selector,
          intent,
          pre_click_validation: preClickValidation,
          aggregate_status: 'DEGRADED_OBSERVATION',
        };
      }
    }

    const aggregateStatus = this.calculateAggregateStatus(
      preClickState,
      { response, error, expectation, sideEffect },
      response,
      clickError
    );

    return {
      click_id: clickId,
      timestamp,
      selector,
      intent,
      pre_click_validation: preClickValidation,
      response_detection: response,
      error_detection: error,
      expectation_check: expectation,
      side_effect_analysis: sideEffect,
      aggregate_status: aggregateStatus,
    };
  }

  private async capturePreClickState(): Promise<{
    url: string;
    domMutationCount: number;
    localStorage: Record<string, string>;
    sessionStorage: Record<string, string>;
    cookies: Array<{ name: string; value: string }>;
  }> {
    const url = this.page.url();
    const state = await this.page.evaluate(() => {
      const ls: Record<string, string> = {};
      const ss: Record<string, string> = {};
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key) ls[key] = window.localStorage.getItem(key) || '';
        }
      } catch { /* localStorage unavailable */ }
      try {
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const key = window.sessionStorage.key(i);
          if (key) ss[key] = window.sessionStorage.getItem(key) || '';
        }
      } catch { /* sessionStorage unavailable */ }
      return { localStorage: ls, sessionStorage: ss, domMutationCount: document.querySelectorAll('*').length };
    });
    const cookies = (await this.page.context().cookies()).map((c) => ({
      name: c.name,
      value: c.value,
    }));

    return { url, ...state, cookies };
  }

  private calculateAggregateStatus(
    _preClick: any,
    _postClick: any,
    response?: ResponseDetection,
    error?: Error
  ): ClickEffectReport['aggregate_status'] {
    if (error) return 'ERROR';
    if (!response) return 'NO_RESPONSE';

    if (response.status === 'NO_RESPONSE' || response.status === 'TIMEOUT') {
      return 'NO_RESPONSE';
    }

    const postClick = _postClick as {
      response?: ResponseDetection;
      error?: ErrorDetection;
      expectation?: ExpectationCheck;
      sideEffect?: SideEffectAnalysis;
    };

    if (postClick.error?.status === 'PAGE_CRASHED') return 'ERROR';
    if (postClick.error?.status === 'ERRORS_DETECTED' && response.status !== 'RESPONDED') return 'UNEXPECTED_CHANGE';
    if (postClick.sideEffect?.status === 'UNEXPECTED_CHANGES') return 'UNEXPECTED_CHANGE';
    if (postClick.expectation?.result === 'FAIL') return 'UNEXPECTED_CHANGE';

    if (postClick.error?.status === 'ERRORS_DETECTED' && response.status === 'RESPONDED') {
      return 'EXPECTED_CHANGE';
    }

    return 'EXPECTED_CHANGE';
  }

  generateClickId(): string {
    return uuidv4();
  }
}
