export interface PerformanceThreshold {
  metric: string;
  good: number;
  needs_improvement: number;
  poor: number;
}

export interface ConcurrencyLimits {
  max_browser_instances: number;
  max_pages_per_browser: number;
  max_parallel_tests: number;
  max_memory_mb: number;
  max_cpu_percent: number;
  max_network_connections: number;
}

export interface TimeoutEntry {
  timeout_ms: number;
  retry_count: number;
  retry_interval_ms: number;
}

export interface TimeoutConfig {
  page_load: TimeoutEntry;
  element_location: TimeoutEntry;
  click_operation: TimeoutEntry;
  network_request: TimeoutEntry;
  ai_call: TimeoutEntry;
  screenshot_capture: TimeoutEntry;
}

export interface ExplorationLimits {
  max_depth: number;
  max_clicks_per_page: number;
  max_interaction_time_ms: number;
  click_depth: 'standard';
  wait_timeout_ms: number;
  navigation_timeout_ms: number;
  retry_count: number;
  flaky_threshold: number;
}

export enum ClickDepthMode {
  QUICK = 'QUICK',
  STANDARD = 'STANDARD',
  DEEP = 'DEEP',
  EXPLORATORY = 'EXPLORATORY',
}

export type DimensionSet = number[];

export interface ClickDepthDimensionMap {
  quick: DimensionSet;
  standard: DimensionSet;
  deep: DimensionSet;
  exploratory: DimensionSet;
}

export const CLICK_DEPTH_DIMENSIONS: ClickDepthDimensionMap = {
  quick: [1, 2],
  standard: [1, 2, 3, 4, 5, 7],
  deep: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  exploratory: [1, 2, 4, 5, 7],
};

export const DEFAULT_CONCURRENCY_LIMITS: ConcurrencyLimits = {
  max_browser_instances: 4,
  max_pages_per_browser: 10,
  max_parallel_tests: 8,
  max_memory_mb: 2048,
  max_cpu_percent: 80,
  max_network_connections: 50,
};

export const DEFAULT_EXPLORATION_LIMITS: ExplorationLimits = {
  max_depth: 3,
  max_clicks_per_page: 20,
  max_interaction_time_ms: 60000,
  click_depth: 'standard',
  wait_timeout_ms: 30000,
  navigation_timeout_ms: 60000,
  retry_count: 1,
  flaky_threshold: 3,
};

export interface AuthConfig {
  type: 'cookie' | 'localStorage' | 'header';
  cookies?: Array<{ name: string; value: string; domain: string; path: string }>;
  localStorage?: Array<{ key: string; value: string }>;
  headers?: Record<string, string>;
}

export interface AIEndpointConfig {
  ollama_base_url?: string;
  openai_base_url?: string;
  openai_api_key?: string;
  request_timeout_ms?: number;
}

export interface SkillConfig {
  performance_thresholds?: PerformanceThreshold[];
  concurrency_limits?: ConcurrencyLimits;
  timeout_config?: TimeoutConfig;
  exploration_limits?: ExplorationLimits;
  click_depth_mode?: ClickDepthMode;
  auto_apply_healing?: boolean;
  mask_regions?: string[];
  network_boundary_authorized?: boolean;
  browserType?: 'chromium' | 'webkit' | 'firefox';
  headless?: boolean;
  viewport?: { width: number; height: number };
  maxInstances?: number;
  maxPagesPerInstance?: number;
  dataPrefix?: string;
  screenshotDir?: string;
  baseUrl?: string;
  ai_endpoints?: AIEndpointConfig;
  skipTargetReachabilityCheck?: boolean;
}
