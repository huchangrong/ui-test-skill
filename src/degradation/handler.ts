import { DegradationLevel } from './detector';

export interface DegradationAction {
  level: DegradationLevel;
  action: string;
  fallback: string;
  output: Record<string, any>;
}

export class DegradationHandler {
  handle(
    level: DegradationLevel,
    context?: Record<string, any>
  ): DegradationAction {
    switch (level) {
      case DegradationLevel.L0:
        return {
          level: DegradationLevel.L0,
          action: 'enable_all_capabilities',
          fallback: 'none',
          output: { degradation_level: 0 },
        };

      case DegradationLevel.L1:
        return {
          level: DegradationLevel.L1,
          action: 'degrade_to_rule_engine',
          fallback: 'rule_engine',
          output: { degradation_level: 1, fallback: 'rule_engine' },
        };

      case DegradationLevel.L2:
        return {
          level: DegradationLevel.L2,
          action: 'screenshots_and_logs_only',
          fallback: 'screenshots_only',
          output: { degradation_level: 2, fallback: 'screenshots_only' },
        };

      case DegradationLevel.L3:
        return {
          level: DegradationLevel.L3,
          action: 'use_available_browsers_only',
          fallback: 'available_browsers_only',
          output: { degradation_level: 3, fallback: 'available_browsers_only' },
        };

      case DegradationLevel.L4:
        return {
          level: DegradationLevel.L4,
          action: 'terminate_with_error',
          fallback: 'none',
          output: { degradation_level: 4, error: 'STAGING_UNREACHABLE' },
        };

      case DegradationLevel.L5:
        return {
          level: DegradationLevel.L5,
          action: 'output_partial_report_with_error_stack',
          fallback: 'none',
          output: {
            degradation_level: 5,
            partial: true,
            error_stack: context?.error_stack ?? 'Unknown error',
          },
        };

      default:
        return {
          level: DegradationLevel.L0,
          action: 'enable_all_capabilities',
          fallback: 'none',
          output: { degradation_level: 0 },
        };
    }
  }
}
