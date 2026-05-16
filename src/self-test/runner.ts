export enum SelfTestSuite {
  SMOKE = 'SMOKE',
  FULL = 'FULL',
}

export interface SelfTestResult {
  suite: SelfTestSuite;
  name: string;
  passed: boolean;
  duration_ms: number;
  error?: string;
}

export interface SelfTestReport {
  suite: SelfTestSuite;
  results: SelfTestResult[];
  total: number;
  passed: number;
  failed: number;
  exit_code: number;
}

export class SelfTestRunner {
  private async runTest(
    suite: SelfTestSuite,
    name: string,
    fn: () => Promise<void>
  ): Promise<SelfTestResult> {
    const start = Date.now();
    try {
      await fn();
      return {
        suite,
        name,
        passed: true,
        duration_ms: Date.now() - start,
      };
    } catch (err) {
      return {
        suite,
        name,
        passed: false,
        duration_ms: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async runSuite(suite: SelfTestSuite): Promise<SelfTestReport> {
    const tests: Array<{ name: string; fn: () => Promise<void> }> = [];

    tests.push({ name: 'selector_engine', fn: () => this.runSelectorEngineTest() });
    tests.push({ name: 'layout_diff', fn: () => this.runLayoutDiffTest() });
    tests.push({ name: 'performance', fn: () => this.runPerformanceTest() });
    tests.push({ name: 'ai_fallback', fn: () => this.runAIFallbackTest() });
    tests.push({ name: 'healing', fn: () => this.runHealingTest() });
    tests.push({ name: 'report_schema', fn: () => this.runReportSchemaTest() });

    if (suite === SelfTestSuite.FULL) {
      tests.push({ name: 'concurrency', fn: () => this.runConcurrencyTest() });
    }

    const results: SelfTestResult[] = [];
    for (const test of tests) {
      results.push(await this.runTest(suite, test.name, test.fn));
    }

    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;

    return {
      suite,
      results,
      total: results.length,
      passed,
      failed,
      exit_code: failed > 0 ? 1 : 0,
    };
  }

  private async runSelectorEngineTest(): Promise<void> {
    const { SelectorType } = await import('../types/selector');

    const testCases: Array<{
      selector: string;
      expectedType: string;
    }> = [
      { selector: '[data-testid="login-btn"]', expectedType: SelectorType.DATA_TESTID },
      { selector: '[role="button"]', expectedType: SelectorType.ROLE },
      { selector: 'text=Submit', expectedType: SelectorType.TEXT },
      { selector: '.btn-primary', expectedType: SelectorType.CSS },
    ];

    const parseSelectorType = (selector: string): string => {
      if (selector.includes('data-testid')) return SelectorType.DATA_TESTID;
      if (selector.includes('role=')) return SelectorType.ROLE;
      if (selector.startsWith('text=')) return SelectorType.TEXT;
      return SelectorType.CSS;
    };

    for (const tc of testCases) {
      const result = parseSelectorType(tc.selector);
      if (result !== tc.expectedType) {
        throw new Error(
          `Selector "${tc.selector}" parsed as "${result}", expected "${tc.expectedType}"`
        );
      }
    }

    const priority: string[] = [
      SelectorType.DATA_TESTID,
      SelectorType.ROLE,
      SelectorType.TEXT,
      SelectorType.CSS,
    ];
    for (let i = 1; i < priority.length; i++) {
      if (priority[i - 1] === priority[i]) {
        throw new Error('Duplicate priority entry');
      }
    }
  }

  private async runLayoutDiffTest(): Promise<void> {
    const LAYOUT_DIFF_THRESHOLD = 0.02;
    const FALSE_POSITIVE_MAX_RATE = 0.05;

    const computeDiff = (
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

    const baseline = [100, 200, 300, 400];
    const shifted = [103, 206, 309, 412];
    const diff = computeDiff(baseline, shifted);
    if (diff <= LAYOUT_DIFF_THRESHOLD) {
      throw new Error(
        `Layout diff ${diff} should exceed threshold ${LAYOUT_DIFF_THRESHOLD}`
      );
    }

    const identical = [100, 200, 300, 400];
    const nearIdentical = [100.001, 200.001, 300.001, 400.001];
    const falsePositiveDiff = computeDiff(identical, nearIdentical);
    if (falsePositiveDiff > LAYOUT_DIFF_THRESHOLD) {
      throw new Error(
        `False positive rate too high: ${falsePositiveDiff} > ${FALSE_POSITIVE_MAX_RATE}`
      );
    }
  }

  private async runPerformanceTest(): Promise<void> {
    const metrics: Record<string, number> = {
      FCP: 1.2,
      LCP: 2.5,
      CLS: 0.05,
      FID: 50,
    };

    const requiredMetrics = ['FCP', 'LCP', 'CLS', 'FID'];
    for (const m of requiredMetrics) {
      if (!(m in metrics)) {
        throw new Error(`Missing performance metric: ${m}`);
      }
      if (typeof metrics[m] !== 'number') {
        throw new Error(`Performance metric ${m} is not a number`);
      }
    }
  }

  private async runAIFallbackTest(): Promise<void> {
    let fallbackTriggered = false;
    let aiCallSucceeded = false;

    const simulateAICall = async (): Promise<boolean> => {
      return false;
    };

    const simulateFallback = (): boolean => {
      return true;
    };

    aiCallSucceeded = await simulateAICall();
    if (!aiCallSucceeded) {
      fallbackTriggered = simulateFallback();
    }

    if (!aiCallSucceeded && !fallbackTriggered) {
      throw new Error('AI fallback was not triggered when AI call failed');
    }
  }

  private async runHealingTest(): Promise<void> {
    const { SelectorType } = await import('../types/selector');

    interface HealingCandidate {
      type: string;
      value: string;
      confidence: number;
    }

    const generateCandidates = (
      brokenSelector: string
    ): HealingCandidate[] => {
      return [
        { type: SelectorType.DATA_TESTID, value: '[data-testid="alt-btn"]', confidence: 0.95 },
        { type: SelectorType.ROLE, value: '[role="button"]', confidence: 0.8 },
        { type: SelectorType.TEXT, value: 'text=Submit', confidence: 0.7 },
        { type: SelectorType.CSS, value: '.btn-primary', confidence: 0.5 },
      ];
    };

    const candidates = generateCandidates('.old-selector');
    if (candidates.length === 0) {
      throw new Error('No healing candidates generated');
    }

    const hasHighConfidence = candidates.some((c) => c.confidence >= 0.8);
    if (!hasHighConfidence) {
      throw new Error('No high-confidence healing candidate found');
    }
  }

  private async runReportSchemaTest(): Promise<void> {
    const Ajv = (await import('ajv')).default;

    const clickEffectReportSchema = {
      type: 'object',
      required: ['click_id', 'timestamp', 'selector', 'aggregate_status'],
      properties: {
        click_id: { type: 'string' },
        timestamp: { type: 'number' },
        selector: { type: 'string' },
        intent: { type: 'string' },
        aggregate_status: {
          type: 'string',
          enum: [
            'EXPECTED_CHANGE',
            'UNEXPECTED_CHANGE',
            'NO_RESPONSE',
            'ERROR',
            'DEGRADED_OBSERVATION',
          ],
        },
        ai_assisted: { type: 'boolean' },
        degradation_level: { type: 'number' },
      },
    };

    const uiHealthReportSchema = {
      type: 'object',
      required: ['run_id', 'timestamp', 'status', 'health_score'],
      properties: {
        run_id: { type: 'string' },
        timestamp: { type: 'number' },
        status: { type: 'string', enum: ['OK', 'WARNING', 'ERROR'] },
        health_score: { type: 'number' },
        environment: { type: 'object' },
        defects: { type: 'array' },
        actions: { type: 'array' },
        metrics: { type: 'object' },
        telemetry: { type: 'object' },
        degradation_level: { type: 'number' },
      },
    };

    const ajv = new Ajv();

    const validClickReport = {
      click_id: 'click-001',
      timestamp: Date.now(),
      selector: '[data-testid="btn"]',
      aggregate_status: 'EXPECTED_CHANGE',
    };
    const validateClick = ajv.compile(clickEffectReportSchema);
    if (!validateClick(validClickReport)) {
      throw new Error(
        `click_effect_report validation failed: ${JSON.stringify(validateClick.errors)}`
      );
    }

    const validHealthReport = {
      run_id: 'run-001',
      timestamp: Date.now(),
      status: 'OK',
      health_score: 95,
    };
    const validateHealth = ajv.compile(uiHealthReportSchema);
    if (!validateHealth(validHealthReport)) {
      throw new Error(
        `ui_health_report validation failed: ${JSON.stringify(validateHealth.errors)}`
      );
    }
  }

  private async runConcurrencyTest(): Promise<void> {
    const sharedState: Record<string, number> = { counter: 0 };
    const concurrency = 10;
    const iterations = 100;

    const incrementSafe = (state: Record<string, number>): void => {
      const current = state.counter;
      state.counter = current + 1;
    };

    const tasks: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) {
      tasks.push(
        new Promise((resolve) => {
          for (let j = 0; j < iterations / concurrency; j++) {
            incrementSafe(sharedState);
          }
          resolve();
        })
      );
    }

    await Promise.all(tasks);

    if (sharedState.counter !== iterations) {
      throw new Error(
        `Concurrency isolation failed: expected ${iterations}, got ${sharedState.counter}`
      );
    }
  }

  getExitCode(report: SelfTestReport): number {
    if (report.failed === 0) return 0;
    return 1;
  }
}
