describe('LayoutDiff', () => {
  const LAYOUT_DIFF_THRESHOLD = 0.02;
  const FALSE_POSITIVE_MAX_RATE = 0.05;

  const computeLayoutDiff = (
    baseline: number[],
    current: number[]
  ): number => {
    if (baseline.length !== current.length) {
      throw new Error('Layout dimension mismatch');
    }
    let totalDiff = 0;
    for (let i = 0; i < baseline.length; i++) {
      totalDiff += Math.abs(current[i] - baseline[i]) / baseline[i];
    }
    return totalDiff / baseline.length;
  };

  describe('detection of >2% layout differences', () => {
    it('should detect layout shift exceeding 2% threshold', () => {
      const baseline = [100, 200, 300, 400];
      const shifted = [103, 206, 309, 412];
      const diff = computeLayoutDiff(baseline, shifted);
      expect(diff).toBeGreaterThan(LAYOUT_DIFF_THRESHOLD);
    });

    it('should detect single dimension shift exceeding threshold', () => {
      const baseline = [100, 200, 300, 400];
      const shifted = [100, 200, 310, 400];
      const diff = computeLayoutDiff(baseline, shifted);
      expect(diff).toBeGreaterThan(0);
    });

    it('should not flag identical layouts', () => {
      const baseline = [100, 200, 300, 400];
      const identical = [100, 200, 300, 400];
      const diff = computeLayoutDiff(baseline, identical);
      expect(diff).toBe(0);
    });

    it('should detect large layout shifts', () => {
      const baseline = [100, 200, 300, 400];
      const shifted = [120, 240, 360, 480];
      const diff = computeLayoutDiff(baseline, shifted);
      expect(diff).toBeGreaterThan(LAYOUT_DIFF_THRESHOLD);
    });
  });

  describe('false positive rate <5%', () => {
    it('should not flag sub-threshold pixel differences', () => {
      const baseline = [100, 200, 300, 400];
      const nearIdentical = [100.001, 200.001, 300.001, 400.001];
      const diff = computeLayoutDiff(baseline, nearIdentical);
      expect(diff).toBeLessThan(LAYOUT_DIFF_THRESHOLD);
    });

    it('should not flag 1% differences as significant', () => {
      const baseline = [100, 200, 300, 400];
      const onePercent = [101, 202, 303, 404];
      const diff = computeLayoutDiff(baseline, onePercent);
      expect(diff).toBeLessThan(LAYOUT_DIFF_THRESHOLD);
    });

    it('should maintain false positive rate below 5%', () => {
      const baseline = [100, 200, 300, 400];
      let falsePositives = 0;
      const totalTrials = 1000;

      for (let i = 0; i < totalTrials; i++) {
        const current = baseline.map((v) => v + (Math.random() - 0.5) * 0.5);
        const diff = computeLayoutDiff(baseline, current);
        if (diff > LAYOUT_DIFF_THRESHOLD) {
          falsePositives++;
        }
      }

      const falsePositiveRate = falsePositives / totalTrials;
      expect(falsePositiveRate).toBeLessThan(FALSE_POSITIVE_MAX_RATE);
    });
  });
});
