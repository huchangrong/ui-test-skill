export enum ErrorCode {
  BASELINE_MISSING = 'BASELINE_MISSING',
  NO_RESPONSE = 'NO_RESPONSE',
  DEGRADED_OBSERVATION = 'DEGRADED_OBSERVATION',
  NOT_APPLICABLE = 'NOT_APPLICABLE',
  METRIC_NOT_AVAILABLE = 'METRIC_NOT_AVAILABLE',
  FLAKY_HEALED = 'FLAKY_HEALED',
  DEGRADED = 'DEGRADED',
  ELEMENT_OCCLUDED = 'ELEMENT_OCCLUDED',
  ELEMENT_DISABLED = 'ELEMENT_DISABLED',
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS',
}

export enum ErrorCategory {
  BLOCKING = 'BLOCKING',
  NON_BLOCKING = 'NON_BLOCKING',
  WARNING = 'WARNING',
}

export interface UITestError {
  code: ErrorCode;
  category: ErrorCategory;
  message: string;
  context?: Record<string, unknown>;
  recoverable: boolean;
  recovery_strategy?: string;
}

export interface ErrorPropagationRule {
  code: ErrorCode;
  category: ErrorCategory;
  action: 'terminate' | 'mark_and_continue' | 'log_only';
}
