import { UITestEngine, type TestScope } from './core/engine';
import type { SkillConfig } from './types';

export { UITestEngine } from './core/engine';
export { BrowserManager } from './core/browser-manager';
export { PageManager, type PageState } from './core/page-manager';
export { StateManager } from './core/state-manager';
export { DegradationDetector, DegradationLevel } from './degradation/detector';
export { DegradationHandler } from './degradation/handler';
export { ReportGenerator } from './report/generator';
export { CredentialManager } from './security/credential-manager';
export { attemptRecovery, type RecoveryStrategy, type RecoveryContext } from './error/recovery';
export { propagateError, BLOCKING_ERRORS, NON_BLOCKING_ERRORS, WARNING_ERRORS } from './error/propagation';
export { ERROR_DEFINITIONS } from './error/codes';

export type {
  SkillConfig,
  AIEndpointConfig,
  AuthConfig,
  TimeoutConfig,
  Defect,
  DefectLocation,
  DefectEvidence,
  DefectContext,
  Action,
  Environment,
  Telemetry,
  UIHealthReport,
  ClickEffectReport,
  PreClickValidation,
  ResponseDetection,
  ErrorDetection,
  ExpectationCheck,
  SideEffectAnalysis,
  PerformanceThreshold,
  ConcurrencyLimits,
  TimeoutEntry,
  ExplorationLimits,
  DimensionSet,
  ClickDepthDimensionMap,
} from './types';

export type { CapabilityResultMap } from './types/capability-results';

export {
  SelectorType,
  ErrorCode,
  ErrorCategory,
  ClickDepthMode,
  CLICK_DEPTH_DIMENSIONS,
  DEFAULT_CONCURRENCY_LIMITS,
  DEFAULT_EXPLORATION_LIMITS,
} from './types';

export type {
  ElementInfo,
  SelectorCandidate,
  SelectorResult,
  SemanticConstraints,
  HealingConstraints,
  BusinessContext,
  Intent,
  UITestError,
  ErrorPropagationRule,
} from './types';

export { mapAllCapabilityResults } from './report/defect-mappers';

export { PageCrawler, discoverPages } from './crawler';
export type { DiscoveredPage, CrawlerConfig } from './crawler';

export async function createSkill(config?: SkillConfig): Promise<UITestEngine> {
  const engine = new UITestEngine(config || {});
  await engine.initialize();
  return engine;
}