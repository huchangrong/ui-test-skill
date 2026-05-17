import type { Page } from 'playwright';

export interface VitalMetric {
  name: string;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  timestamp: number;
}

export interface VitalsRun {
  run_number: number;
  metrics: VitalMetric[];
  timestamp: string;
}

export interface VitalsAggregated {
  url: string;
  runs: number;
  p75: Record<string, number>;
  raw_data: VitalsRun[];
  network_profile?: string;
  timestamp: string;
}

export const PERFORMANCE_THRESHOLDS: Record<string, { good: number; 'needs-improvement': number; poor: number }> = {
  LCP: { good: 2500, 'needs-improvement': 4000, poor: Infinity },
  FCP: { good: 1800, 'needs-improvement': 3000, poor: Infinity },
  CLS: { good: 0.1, 'needs-improvement': 0.25, poor: Infinity },
  TTFB: { good: 800, 'needs-improvement': 1800, poor: Infinity },
  FID: { good: 100, 'needs-improvement': 300, poor: Infinity },
  INP: { good: 200, 'needs-improvement': 500, poor: Infinity },
};

export function rateMetric(name: string, value: number): 'good' | 'needs-improvement' | 'poor' {
  const thresholds = PERFORMANCE_THRESHOLDS[name];
  if (!thresholds) return 'good';
  if (value <= thresholds.good) return 'good';
  if (value <= thresholds['needs-improvement']) return 'needs-improvement';
  return 'poor';
}

export async function collectWebVitals(page: Page, runs: number = 2): Promise<VitalsAggregated> {
  const url = page.url();
  const allRuns: VitalsRun[] = [];

  for (let i = 0; i < runs; i++) {
    try {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 8000 });
      await page.waitForTimeout(1000);
    } catch {
      continue;
    }

    const metrics = await page.evaluate(() => {
      return new Promise<{ name: string; value: number; timestamp: number }[]>((resolve) => {
        const results: { name: string; value: number; timestamp: number }[] = [];
        const observed = new Set<string>();
        const targetMetrics = ['FCP', 'LCP', 'CLS', 'TTFB'];

        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const name = entry.name;
            if (targetMetrics.includes(name) && !observed.has(name)) {
              observed.add(name);
              let value: number;
              if (name === 'CLS') {
                value = (entry as PerformanceEntry & { value: number }).value;
              } else {
                value = entry.startTime;
              }
              results.push({ name, value, timestamp: Date.now() });
            }
          }
          if (observed.size >= targetMetrics.length) {
            observer.disconnect();
            resolve(results);
          }
        });

        observer.observe({ type: 'paint', buffered: true });
        try { observer.observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
        try { observer.observe({ type: 'layout-shift', buffered: true }); } catch {}
        try { observer.observe({ type: 'navigation', buffered: true }); } catch {}

        const performanceEntries = performance.getEntriesByType('paint');
        for (const entry of performanceEntries) {
          if (entry.name === 'first-contentful-paint' && !observed.has('FCP')) {
            observed.add('FCP');
            results.push({ name: 'FCP', value: entry.startTime, timestamp: Date.now() });
          }
        }

        const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
        for (const entry of navEntries) {
          if (!observed.has('TTFB')) {
            observed.add('TTFB');
            results.push({ name: 'TTFB', value: entry.responseStart, timestamp: Date.now() });
          }
        }

        setTimeout(() => {
          observer.disconnect();
          resolve(results);
        }, 2000);
      });
    });

    const vitalMetrics: VitalMetric[] = metrics.map((m) => ({
      name: m.name,
      value: m.value,
      rating: rateMetric(m.name, m.value),
      timestamp: m.timestamp,
    }));

    allRuns.push({
      run_number: i + 1,
      metrics: vitalMetrics,
      timestamp: new Date().toISOString(),
    });
  }

  const metricNames = new Set<string>();
  for (const run of allRuns) {
    for (const m of run.metrics) {
      metricNames.add(m.name);
    }
  }

  const p75: Record<string, number> = {};
  for (const name of metricNames) {
    const values = allRuns
      .map((run) => run.metrics.find((m) => m.name === name)?.value)
      .filter((v): v is number => v !== undefined)
      .sort((a, b) => a - b);
    if (values.length > 0) {
      const idx = Math.ceil(values.length * 0.75) - 1;
      p75[name] = values[Math.max(0, idx)];
    }
  }

  return {
    url,
    runs,
    p75,
    raw_data: allRuns,
    timestamp: new Date().toISOString(),
  };
}
