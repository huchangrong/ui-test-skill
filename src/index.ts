import { UITestEngine, type TestScope } from './core/engine';
import type { SkillConfig } from './types';

export { UITestEngine } from './core/engine';
export { BrowserManager } from './core/browser-manager';
export { PageManager, type PageState } from './core/page-manager';
export { StateManager } from './core/state-manager';

export type {
  SkillConfig,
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

export async function createSkill(config?: SkillConfig): Promise<UITestEngine> {
  const engine = new UITestEngine(config || {});
  await engine.initialize();
  return engine;
}