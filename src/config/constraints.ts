import {
  PerformanceThreshold,
  ConcurrencyLimits,
  ClickDepthMode,
  CLICK_DEPTH_DIMENSIONS,
  DEFAULT_CONCURRENCY_LIMITS,
  DEFAULT_EXPLORATION_LIMITS,
} from '../types';

export { CLICK_DEPTH_DIMENSIONS, DEFAULT_CONCURRENCY_LIMITS, DEFAULT_EXPLORATION_LIMITS };

export const DEFAULT_PERFORMANCE_THRESHOLDS: PerformanceThreshold[] = [
  { metric: 'LCP', good: 2500, needs_improvement: 4000, poor: 6000 },
  { metric: 'FCP', good: 1800, needs_improvement: 3000, poor: 5000 },
  { metric: 'CLS', good: 0.1, needs_improvement: 0.25, poor: 0.5 },
  { metric: 'TTFB', good: 800, needs_improvement: 1800, poor: 3000 },
  { metric: 'FID', good: 100, needs_improvement: 300, poor: 500 },
  { metric: 'INP', good: 200, needs_improvement: 500, poor: 800 },
];

export function ratePerformance(metric: string, value: number): 'good' | 'needs-improvement' | 'poor' {
  const threshold = DEFAULT_PERFORMANCE_THRESHOLDS.find((t) => t.metric === metric);
  if (!threshold) return 'needs-improvement';

  if (value <= threshold.good) return 'good';
  if (value <= threshold.needs_improvement) return 'needs-improvement';
  return 'poor';
}

export function isWithinConcurrencyLimits(current: Partial<ConcurrencyLimits>): boolean {
  const defaults = DEFAULT_CONCURRENCY_LIMITS;

  if (current.max_browser_instances !== undefined && current.max_browser_instances > defaults.max_browser_instances) {
    return false;
  }
  if (current.max_pages_per_browser !== undefined && current.max_pages_per_browser > defaults.max_pages_per_browser) {
    return false;
  }
  if (current.max_parallel_tests !== undefined && current.max_parallel_tests > defaults.max_parallel_tests) {
    return false;
  }
  if (current.max_memory_mb !== undefined && current.max_memory_mb > defaults.max_memory_mb) {
    return false;
  }
  if (current.max_cpu_percent !== undefined && current.max_cpu_percent > defaults.max_cpu_percent) {
    return false;
  }
  if (current.max_network_connections !== undefined && current.max_network_connections > defaults.max_network_connections) {
    return false;
  }

  return true;
}

export function getEnabledDimensions(mode: ClickDepthMode): number[] {
  const modeKey = mode.toLowerCase() as keyof typeof CLICK_DEPTH_DIMENSIONS;
  return CLICK_DEPTH_DIMENSIONS[modeKey] ?? CLICK_DEPTH_DIMENSIONS.standard;
}
