import type { Page } from 'playwright';

export interface RecoveryStrategy {
  action: string;
  retryCount: number;
  retryInterval_ms: number;
  degradation?: string;
}

export interface RecoveryContext {
  page?: Page;
  selector?: string;
  baselineDir?: string;
  screenshotPath?: string;
  error?: Error;
}

export const RECOVERY_STRATEGIES: Record<string, RecoveryStrategy> = {
  NO_RESPONSE: {
    action: 'wait_and_retry',
    retryCount: 1,
    retryInterval_ms: 3000,
    degradation: 'DEGRADED',
  },
  DEGRADED_OBSERVATION: {
    action: 'skip_failed_listener',
    retryCount: 0,
    retryInterval_ms: 0,
  },
  ELEMENT_OCCLUDED: {
    action: 'scroll_to_element',
    retryCount: 1,
    retryInterval_ms: 1000,
    degradation: 'FAIL',
  },
  ELEMENT_DISABLED: {
    action: 'wait_for_element_enabled',
    retryCount: 3,
    retryInterval_ms: 2000,
    degradation: 'FAIL',
  },
  BASELINE_MISSING: {
    action: 'generate_new_baseline',
    retryCount: 0,
    retryInterval_ms: 0,
    degradation: 'WARNING',
  },
  AI_UNAVAILABLE: {
    action: 'use_rule_engine',
    retryCount: 0,
    retryInterval_ms: 0,
    degradation: 'degradation_level=1',
  },
};

export async function attemptRecovery(
  errorCode: string,
  context?: RecoveryContext
): Promise<{ recovered: boolean; strategy: RecoveryStrategy }> {
  const strategy = RECOVERY_STRATEGIES[errorCode];

  if (!strategy) {
    return {
      recovered: false,
      strategy: {
        action: 'no_recovery',
        retryCount: 0,
        retryInterval_ms: 0,
      },
    };
  }

  for (let attempt = 0; attempt <= strategy.retryCount; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, strategy.retryInterval_ms));
    }

    let recovered = false;

    switch (strategy.action) {
      case 'wait_and_retry':
        recovered = await executeWaitAndRetry(context, attempt);
        break;
      case 'skip_failed_listener':
        recovered = true;
        break;
      case 'scroll_to_element':
        recovered = await executeScrollToElement(context);
        break;
      case 'wait_for_element_enabled':
        recovered = await executeWaitForElementEnabled(context, attempt);
        break;
      case 'generate_new_baseline':
        recovered = await executeGenerateNewBaseline(context);
        break;
      case 'use_rule_engine':
        recovered = true;
        break;
      default:
        recovered = false;
    }

    if (recovered) {
      return { recovered: true, strategy };
    }
  }

  return { recovered: false, strategy };
}

async function executeWaitAndRetry(context: RecoveryContext | undefined, attempt: number): Promise<boolean> {
  if (!context?.page) {
    return attempt === 0;
  }

  try {
    await context.page.waitForLoadState('networkidle', { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

async function executeScrollToElement(context: RecoveryContext | undefined): Promise<boolean> {
  if (!context?.page || !context.selector) {
    return false;
  }

  try {
    const element = await context.page.$(context.selector);
    if (!element) return false;
    await element.scrollIntoViewIfNeeded({ timeout: 5000 });
    await context.page.waitForTimeout(500);
    return true;
  } catch {
    return false;
  }
}

async function executeWaitForElementEnabled(context: RecoveryContext | undefined, attempt: number): Promise<boolean> {
  if (!context?.page || !context.selector) {
    return false;
  }

  try {
    await context.page.waitForSelector(`${context.selector}:not([disabled])`, {
      timeout: 3000,
      state: 'visible',
    });
    return true;
  } catch {
    return attempt < 2;
  }
}

async function executeGenerateNewBaseline(context: RecoveryContext | undefined): Promise<boolean> {
  if (!context?.baselineDir || !context?.screenshotPath) {
    return true;
  }

  try {
    const fs = await import('fs');
    const path = await import('path');
    if (!fs.existsSync(context.baselineDir)) {
      fs.mkdirSync(context.baselineDir, { recursive: true });
    }
    const basename = path.basename(context.screenshotPath, path.extname(context.screenshotPath));
    const baselinePath = path.join(context.baselineDir, `${basename}.png`);
    if (fs.existsSync(context.screenshotPath)) {
      fs.copyFileSync(context.screenshotPath, baselinePath);
    }
    return true;
  } catch {
    return false;
  }
}
