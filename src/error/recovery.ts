export interface RecoveryStrategy {
  action: string;
  retryCount: number;
  retryInterval_ms: number;
  degradation?: string;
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
  context?: any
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
        recovered = attempt < strategy.retryCount;
        break;
      case 'skip_failed_listener':
        recovered = true;
        break;
      case 'scroll_to_element':
        recovered = attempt < strategy.retryCount;
        break;
      case 'wait_for_element_enabled':
        recovered = attempt < strategy.retryCount;
        break;
      case 'generate_new_baseline':
        recovered = true;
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
