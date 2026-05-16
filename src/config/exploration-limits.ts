import { ExplorationLimits } from '../types';

export const DEFAULT_LIMITS: ExplorationLimits = {
  max_depth: 3,
  max_clicks_per_page: 20,
  max_interaction_time_ms: 60000,
  click_depth: 'standard',
  wait_timeout_ms: 30000,
  navigation_timeout_ms: 60000,
  retry_count: 1,
  flaky_threshold: 3,
};

export function getExplorationLimits(overrides?: Partial<ExplorationLimits>): ExplorationLimits {
  if (!overrides) return { ...DEFAULT_LIMITS };
  return { ...DEFAULT_LIMITS, ...overrides };
}

export function validateLimits(limits: ExplorationLimits): { valid: boolean; violations: string[] } {
  const violations: string[] = [];

  if (limits.max_depth < 1) {
    violations.push('max_depth must be at least 1');
  }
  if (limits.max_depth > 10) {
    violations.push('max_depth must not exceed 10');
  }
  if (limits.max_clicks_per_page < 1) {
    violations.push('max_clicks_per_page must be at least 1');
  }
  if (limits.max_clicks_per_page > 100) {
    violations.push('max_clicks_per_page must not exceed 100');
  }
  if (limits.max_interaction_time_ms < 1000) {
    violations.push('max_interaction_time_ms must be at least 1000');
  }
  if (limits.max_interaction_time_ms > 300000) {
    violations.push('max_interaction_time_ms must not exceed 300000');
  }
  if (limits.wait_timeout_ms < 1000) {
    violations.push('wait_timeout_ms must be at least 1000');
  }
  if (limits.navigation_timeout_ms < 1000) {
    violations.push('navigation_timeout_ms must be at least 1000');
  }
  if (limits.retry_count < 0) {
    violations.push('retry_count must be non-negative');
  }
  if (limits.flaky_threshold < 1) {
    violations.push('flaky_threshold must be at least 1');
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}
