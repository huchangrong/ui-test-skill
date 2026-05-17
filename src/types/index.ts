export type {
  HitTarget,
  TimingValidity,
  Accessibility,
  PreClickValidation,
  ResponseDimensions,
  ResponseDetection,
  ErrorSignals,
  ErrorDetection,
  ExpectationCheck,
  UnexpectedChanges,
  SideEffectAnalysis,
  ClickEffectReport,
} from './click-effect';

export type {
  Defect,
  DefectLocation,
  DefectEvidence,
  DefectContext,
  Action,
  Environment,
  Telemetry,
  UIHealthReport,
} from './report';

export type { CapabilityResultMap } from './capability-results';

export {
  SelectorType,
} from './selector';

export type {
  ElementInfo,
  SelectorCandidate,
  SelectorResult,
} from './selector';

export type {
  SemanticConstraints,
  HealingConstraints,
  BusinessContext,
  Intent,
} from './healing';

export {
  ErrorCode,
  ErrorCategory,
} from './error';

export type {
  UITestError,
  ErrorPropagationRule,
} from './error';

export type {
  ClickDepthMode,
  ClickDepthDimensionMap,
} from './config';

export {
  CLICK_DEPTH_DIMENSIONS,
  DEFAULT_CONCURRENCY_LIMITS,
  DEFAULT_EXPLORATION_LIMITS,
} from './config';

export type {
  AIEndpointConfig,
  AuthConfig,
  PerformanceThreshold,
  ConcurrencyLimits,
  TimeoutEntry,
  TimeoutConfig,
  ExplorationLimits,
  DimensionSet,
  SkillConfig,
} from './config';
