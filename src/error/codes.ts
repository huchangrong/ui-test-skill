import { ErrorCode, ErrorCategory } from '../types/error';

export { ErrorCode, ErrorCategory } from '../types/error';

export const ERROR_DEFINITIONS: Record<
  ErrorCode,
  {
    message: string;
    category: ErrorCategory;
    description: string;
    recoveryHint: string;
  }
> = {
  [ErrorCode.BASELINE_MISSING]: {
    message: 'Baseline snapshot not found',
    category: ErrorCategory.WARNING,
    description:
      'No baseline screenshot or layout data exists for comparison. A new baseline will be generated automatically.',
    recoveryHint: 'Allow baseline generation and mark result as WARNING',
  },
  [ErrorCode.NO_RESPONSE]: {
    message: 'No response detected after click',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'The target element did not produce any observable response within the configured timeout period.',
    recoveryHint: 'Wait and retry once, then mark as DEGRADED',
  },
  [ErrorCode.DEGRADED_OBSERVATION]: {
    message: 'Observation quality degraded',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'One or more observation listeners failed, reducing the quality of click effect detection.',
    recoveryHint: 'Skip failed listener and continue with available observers',
  },
  [ErrorCode.NOT_APPLICABLE]: {
    message: 'Test not applicable to current context',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'The test scenario does not apply to the current page state or element type.',
    recoveryHint: 'Skip this test and log the reason',
  },
  [ErrorCode.METRIC_NOT_AVAILABLE]: {
    message: 'Performance metric not available',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'A requested performance metric could not be collected from the browser.',
    recoveryHint: 'Use available metrics and mark missing ones as SKIP',
  },
  [ErrorCode.FLAKY_HEALED]: {
    message: 'Flaky test result healed by self-healing',
    category: ErrorCategory.WARNING,
    description:
      'The test produced a flaky result that was automatically healed through selector or interaction recovery.',
    recoveryHint: 'Log healing action and mark result as WARNING',
  },
  [ErrorCode.DEGRADED]: {
    message: 'Skill operating in degraded mode',
    category: ErrorCategory.WARNING,
    description:
      'One or more capabilities are unavailable and the skill is operating with reduced functionality.',
    recoveryHint: 'Check degradation level and apply corresponding fallback strategy',
  },
  [ErrorCode.ELEMENT_OCCLUDED]: {
    message: 'Target element is occluded',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'The target element exists in the DOM but is visually blocked by another element, preventing interaction.',
    recoveryHint: 'Scroll element into view and retry once',
  },
  [ErrorCode.ELEMENT_DISABLED]: {
    message: 'Target element is disabled',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'The target element is present but currently disabled, preventing user interaction.',
    recoveryHint: 'Wait for element to become enabled, retry up to 3 times',
  },
  [ErrorCode.PARTIAL_SUCCESS]: {
    message: 'Partial success with some failures',
    category: ErrorCategory.NON_BLOCKING,
    description:
      'The test run completed with a mix of successful and failed assertions or observations.',
    recoveryHint: 'Report partial results and continue with remaining tests',
  },
};
