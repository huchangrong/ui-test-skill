import { ErrorCode, ErrorCategory, UITestError } from '../types/error';

export const BLOCKING_ERRORS: ErrorCode[] = [
  ErrorCode.NO_RESPONSE,
  ErrorCode.DEGRADED,
  ErrorCode.BASELINE_MISSING,
];

export const NON_BLOCKING_ERRORS: ErrorCode[] = [
  ErrorCode.BASELINE_MISSING,
  ErrorCode.NO_RESPONSE,
  ErrorCode.DEGRADED_OBSERVATION,
  ErrorCode.NOT_APPLICABLE,
  ErrorCode.METRIC_NOT_AVAILABLE,
  ErrorCode.FLAKY_HEALED,
  ErrorCode.DEGRADED,
  ErrorCode.ELEMENT_OCCLUDED,
  ErrorCode.ELEMENT_DISABLED,
  ErrorCode.PARTIAL_SUCCESS,
];

export const WARNING_ERRORS: string[] = [
  'AI_FALLBACK_USED',
  'SELECTOR_HEALED',
  'PERFORMANCE_THRESHOLD_EXCEEDED',
];

export interface AggregationRule {
  childStatuses: string[];
  parentStatus: string;
}

export const AGGREGATION_RULES: AggregationRule[] = [
  {
    childStatuses: ['EXPECTED_CHANGE', 'EXPECTED_CHANGE'],
    parentStatus: 'EXPECTED_CHANGE',
  },
  {
    childStatuses: ['EXPECTED_CHANGE', 'UNEXPECTED_CHANGE'],
    parentStatus: 'UNEXPECTED_CHANGE',
  },
  {
    childStatuses: ['EXPECTED_CHANGE', 'NO_RESPONSE'],
    parentStatus: 'DEGRADED_OBSERVATION',
  },
  {
    childStatuses: ['EXPECTED_CHANGE', 'ERROR'],
    parentStatus: 'ERROR',
  },
  {
    childStatuses: ['UNEXPECTED_CHANGE', 'UNEXPECTED_CHANGE'],
    parentStatus: 'UNEXPECTED_CHANGE',
  },
  {
    childStatuses: ['UNEXPECTED_CHANGE', 'NO_RESPONSE'],
    parentStatus: 'DEGRADED_OBSERVATION',
  },
  {
    childStatuses: ['UNEXPECTED_CHANGE', 'ERROR'],
    parentStatus: 'ERROR',
  },
  {
    childStatuses: ['NO_RESPONSE', 'NO_RESPONSE'],
    parentStatus: 'NO_RESPONSE',
  },
  {
    childStatuses: ['NO_RESPONSE', 'ERROR'],
    parentStatus: 'ERROR',
  },
  {
    childStatuses: ['ERROR', 'ERROR'],
    parentStatus: 'ERROR',
  },
  {
    childStatuses: ['DEGRADED_OBSERVATION', 'DEGRADED_OBSERVATION'],
    parentStatus: 'DEGRADED_OBSERVATION',
  },
  {
    childStatuses: ['DEGRADED_OBSERVATION', 'ERROR'],
    parentStatus: 'ERROR',
  },
];

export function propagateError(
  error: UITestError
): 'terminate' | 'mark_and_continue' | 'log_only' {
  if (error.category === ErrorCategory.BLOCKING) {
    return 'terminate';
  }

  if (BLOCKING_ERRORS.includes(error.code)) {
    return 'terminate';
  }

  if (error.category === ErrorCategory.NON_BLOCKING) {
    return 'mark_and_continue';
  }

  if (error.category === ErrorCategory.WARNING) {
    return 'log_only';
  }

  return 'mark_and_continue';
}

export function aggregateStatuses(childStatuses: string[]): string {
  if (childStatuses.length === 0) return 'EXPECTED_CHANGE';
  if (childStatuses.length === 1) return childStatuses[0];

  const statusPriority: Record<string, number> = {
    ERROR: 4,
    UNEXPECTED_CHANGE: 3,
    DEGRADED_OBSERVATION: 2,
    NO_RESPONSE: 2,
    EXPECTED_CHANGE: 0,
  };

  for (const rule of AGGREGATION_RULES) {
    if (
      rule.childStatuses.length === childStatuses.length &&
      rule.childStatuses.every((s, i) => s === childStatuses[i])
    ) {
      return rule.parentStatus;
    }
  }

  let maxPriority = -1;
  let result = 'EXPECTED_CHANGE';
  for (const status of childStatuses) {
    const priority = statusPriority[status] ?? 0;
    if (priority > maxPriority) {
      maxPriority = priority;
      result = status;
    }
  }

  return result;
}
