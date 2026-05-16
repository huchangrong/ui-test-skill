import type { Page } from 'playwright';
import type { ClickEffectReport, ExplorationLimits } from '../../types';
import { ClickObserver } from './click-observer';

export interface FlowStep {
  name: string;
  selector: string;
  action: 'click' | 'type' | 'select';
  value?: string;
  intent?: string;
  expectedOutcome?: string;
}

export interface FlowResult {
  flow_name: string;
  steps: Array<{
    step: FlowStep;
    click_report?: ClickEffectReport;
    passed: boolean;
    error?: string;
  }>;
  status: 'COMPLETED' | 'PARTIAL_SUCCESS';
  timestamp: string;
}

export interface ExplorationResult {
  trajectory: Array<{
    url: string;
    action: string;
    selector: string;
    result: string;
  }>;
  anomalies: Array<{
    type: string;
    description: string;
    evidence: string;
  }>;
  pages_visited: number;
  interactions_count: number;
}

export async function simulateFlow(
  page: Page,
  steps: FlowStep[],
  flowName?: string
): Promise<FlowResult> {
  const observer = new ClickObserver(page);
  const results: FlowResult['steps'] = [];
  let hasFailure = false;

  for (const step of steps) {
    let passed = false;
    let error: string | undefined;
    let clickReport: ClickEffectReport | undefined;

    try {
      if (step.action === 'click') {
        clickReport = await observer.observeClickEffect(step.selector, step.intent);
        passed = clickReport.aggregate_status === 'EXPECTED_CHANGE';
        if (!passed) {
          error = `Aggregate status: ${clickReport.aggregate_status}`;
        }
      } else if (step.action === 'type' && step.value !== undefined) {
        await page.fill(step.selector, step.value);
        clickReport = await observer.observeClickEffect(step.selector, step.intent);
        passed = true;
      } else if (step.action === 'select' && step.value !== undefined) {
        await page.selectOption(step.selector, step.value);
        clickReport = await observer.observeClickEffect(step.selector, step.intent);
        passed = true;
      }

      if (!passed && !hasFailure) {
        try {
          await page.waitForTimeout(500);
          if (step.action === 'click') {
            clickReport = await observer.observeClickEffect(step.selector, step.intent);
            passed = clickReport.aggregate_status === 'EXPECTED_CHANGE';
            if (passed) {
              error = 'FLAKY: passed on retry';
            }
          }
        } catch {
          error = error ? `${error}; FLAKY retry also failed` : 'FLAKY retry failed';
        }
      }
    } catch (e: any) {
      error = e.message;
      passed = false;
    }

    if (!passed) hasFailure = true;
    results.push({ step, click_report: clickReport, passed, error });
  }

  return {
    flow_name: flowName ?? 'unnamed_flow',
    steps: results,
    status: hasFailure ? 'PARTIAL_SUCCESS' : 'COMPLETED',
    timestamp: new Date().toISOString(),
  };
}

export async function exploreAndTest(
  page: Page,
  limits: ExplorationLimits
): Promise<ExplorationResult> {
  const observer = new ClickObserver(page);
  const trajectory: ExplorationResult['trajectory'] = [];
  const anomalies: ExplorationResult['anomalies'] = [];
  const visitedUrls = new Set<string>();
  let interactionsCount = 0;

  const startTime = Date.now();

  async function exploreCurrentPage(depth: number): Promise<void> {
    if (depth > limits.max_depth) return;
    if (Date.now() - startTime > limits.max_interaction_time_ms) return;
    if (interactionsCount >= limits.max_clicks_per_page) return;

    const currentUrl = page.url();
    visitedUrls.add(currentUrl);

    const maxClicksPerPage = limits.max_clicks_per_page;
    const interactiveElements = await page.evaluate((maxCount: number) => {
      const elements: Array<{ selector: string; tag: string; text: string; role: string }> = [];
      const candidates = document.querySelectorAll(
        'a, button, [role="button"], [role="link"], input[type="submit"], input[type="button"], [tabindex]:not([tabindex="-1"])'
      );

      for (const el of candidates) {
        const htmlEl = el as HTMLElement;
        const rect = htmlEl.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (htmlEl.hasAttribute('disabled')) continue;

        let selector = '';
        if (htmlEl.id) {
          selector = `#${htmlEl.id}`;
        } else if (htmlEl.getAttribute('aria-label')) {
          selector = `${htmlEl.tagName.toLowerCase()}[aria-label="${htmlEl.getAttribute('aria-label')}"]`;
        } else {
          const text = (htmlEl.textContent ?? '').trim().substring(0, 30);
          if (text) {
            selector = `${htmlEl.tagName.toLowerCase()}:has-text("${text}")`;
          } else {
            continue;
          }
        }

        elements.push({
          selector,
          tag: htmlEl.tagName.toLowerCase(),
          text: (htmlEl.textContent ?? '').trim().substring(0, 50),
          role: htmlEl.getAttribute('role') ?? '',
        });
      }

      return elements.slice(0, maxCount);
    }, maxClicksPerPage);

    for (const element of interactiveElements) {
      if (interactionsCount >= limits.max_clicks_per_page) break;
      if (Date.now() - startTime > limits.max_interaction_time_ms) break;

      try {
        const report = await observer.observeClickEffect(element.selector);

        interactionsCount++;
        trajectory.push({
          url: page.url(),
          action: 'click',
          selector: element.selector,
          result: report.aggregate_status,
        });

        if (report.aggregate_status === 'ERROR' || report.aggregate_status === 'UNEXPECTED_CHANGE') {
          anomalies.push({
            type: report.aggregate_status,
            description: `Click on ${element.selector} resulted in ${report.aggregate_status}`,
            evidence: JSON.stringify({
              selector: element.selector,
              error_detection: report.error_detection,
              side_effect_analysis: report.side_effect_analysis,
            }),
          });
        }

        const newUrl = page.url();
        if (newUrl !== currentUrl) {
          visitedUrls.add(newUrl);
          await exploreCurrentPage(depth + 1);
          await page.goBack({ waitUntil: 'networkidle' }).catch(() => {});
          await page.waitForTimeout(500);
        }
      } catch {
        interactionsCount++;
        trajectory.push({
          url: page.url(),
          action: 'click',
          selector: element.selector,
          result: 'FAILED',
        });
      }
    }
  }

  await exploreCurrentPage(0);

  return {
    trajectory,
    anomalies,
    pages_visited: visitedUrls.size,
    interactions_count: interactionsCount,
  };
}
