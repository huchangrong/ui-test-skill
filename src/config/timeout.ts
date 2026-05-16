import { TimeoutConfig, TimeoutEntry } from '../types';

export const DEFAULT_TIMEOUTS: TimeoutConfig = {
  page_load: {
    timeout_ms: 30000,
    retry_count: 2,
    retry_interval_ms: 1000,
  },
  element_location: {
    timeout_ms: 10000,
    retry_count: 3,
    retry_interval_ms: 500,
  },
  click_operation: {
    timeout_ms: 5000,
    retry_count: 1,
    retry_interval_ms: 200,
  },
  network_request: {
    timeout_ms: 30000,
    retry_count: 2,
    retry_interval_ms: 1000,
  },
  ai_call: {
    timeout_ms: 60000,
    retry_count: 1,
    retry_interval_ms: 2000,
  },
  screenshot_capture: {
    timeout_ms: 10000,
    retry_count: 2,
    retry_interval_ms: 500,
  },
};

export function getTimeoutConfig(overrides?: Partial<TimeoutConfig>): TimeoutConfig {
  if (!overrides) return { ...DEFAULT_TIMEOUTS };

  const result: TimeoutConfig = { ...DEFAULT_TIMEOUTS };

  for (const key of Object.keys(overrides) as (keyof TimeoutConfig)[]) {
    if (overrides[key]) {
      result[key] = { ...DEFAULT_TIMEOUTS[key], ...overrides[key] };
    }
  }

  return result;
}

export function calculateTotalTimeout(operation: keyof TimeoutConfig): number {
  const entry: TimeoutEntry = DEFAULT_TIMEOUTS[operation];
  return entry.timeout_ms + (entry.retry_count * (entry.timeout_ms + entry.retry_interval_ms));
}
