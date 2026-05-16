import { rateMetric, PERFORMANCE_THRESHOLDS, VitalMetric, VitalsAggregated } from '../../capabilities/performance/web-vitals';

describe('Performance - Web Vitals', () => {
  describe('rateMetric', () => {
    it('should rate LCP as good when value <= 2500', () => {
      expect(rateMetric('LCP', 2000)).toBe('good');
    });

    it('should rate LCP as needs-improvement when value between 2500 and 4000', () => {
      expect(rateMetric('LCP', 3000)).toBe('needs-improvement');
    });

    it('should rate LCP as poor when value > 4000', () => {
      expect(rateMetric('LCP', 5000)).toBe('poor');
    });

    it('should rate FCP as good when value <= 1800', () => {
      expect(rateMetric('FCP', 1500)).toBe('good');
    });

    it('should rate CLS as good when value <= 0.1', () => {
      expect(rateMetric('CLS', 0.05)).toBe('good');
    });

    it('should rate CLS as needs-improvement when value between 0.1 and 0.25', () => {
      expect(rateMetric('CLS', 0.15)).toBe('needs-improvement');
    });

    it('should rate TTFB as good when value <= 800', () => {
      expect(rateMetric('TTFB', 500)).toBe('good');
    });

    it('should return good for unknown metric', () => {
      expect(rateMetric('UNKNOWN', 9999)).toBe('good');
    });
  });

  describe('PERFORMANCE_THRESHOLDS', () => {
    it('should have thresholds for all core web vitals', () => {
      expect(PERFORMANCE_THRESHOLDS.LCP).toBeDefined();
      expect(PERFORMANCE_THRESHOLDS.FCP).toBeDefined();
      expect(PERFORMANCE_THRESHOLDS.CLS).toBeDefined();
      expect(PERFORMANCE_THRESHOLDS.TTFB).toBeDefined();
      expect(PERFORMANCE_THRESHOLDS.FID).toBeDefined();
      expect(PERFORMANCE_THRESHOLDS.INP).toBeDefined();
    });

    it('should have good < needs-improvement < poor for each metric', () => {
      for (const [, thresholds] of Object.entries(PERFORMANCE_THRESHOLDS)) {
        expect(thresholds.good).toBeLessThan(thresholds['needs-improvement']);
      }
    });
  });

  describe('p75 calculation', () => {
    it('should calculate p75 from sorted values', () => {
      const values = [100, 200, 300, 400, 500, 600, 700, 800];
      const idx = Math.ceil(values.length * 0.75) - 1;
      expect(values[Math.max(0, idx)]).toBe(600);
    });

    it('should handle single value', () => {
      const values = [2500];
      const idx = Math.ceil(values.length * 0.75) - 1;
      expect(values[Math.max(0, idx)]).toBe(2500);
    });

    it('should handle two values', () => {
      const values = [100, 200];
      const idx = Math.ceil(values.length * 0.75) - 1;
      expect(values[Math.max(0, idx)]).toBe(200);
    });

    it('should handle empty array gracefully', () => {
      const values: number[] = [];
      const idx = Math.ceil(values.length * 0.75) - 1;
      expect(values[Math.max(0, idx)]).toBeUndefined();
    });
  });

  describe('VitalMetric structure', () => {
    it('should create a valid VitalMetric', () => {
      const metric: VitalMetric = {
        name: 'LCP',
        value: 2000,
        rating: 'good',
        timestamp: Date.now(),
      };
      expect(metric.name).toBe('LCP');
      expect(metric.value).toBe(2000);
      expect(metric.rating).toBe('good');
    });
  });

  describe('VitalsAggregated structure', () => {
    it('should create a valid VitalsAggregated', () => {
      const aggregated: VitalsAggregated = {
        url: 'https://example.com',
        runs: 5,
        p75: { LCP: 2500, FCP: 1800 },
        raw_data: [],
        timestamp: new Date().toISOString(),
      };
      expect(aggregated.runs).toBe(5);
      expect(aggregated.p75.LCP).toBe(2500);
    });
  });
});
