import * as fs from 'fs';
import * as path from 'path';
import type { SkillConfig, Telemetry } from '../types';
import type { CapabilityResultMap } from '../types/capability-results';
import { BrowserManager } from './browser-manager';
import { PageManager } from './page-manager';
import { StateManager } from './state-manager';
import { findVisualRegression } from '../capabilities/layout/visual-regression';
import { checkLayout } from '../capabilities/layout/check-layout';
import { collectWebVitals } from '../capabilities/performance/web-vitals';
import { auditAccessibility } from '../capabilities/accessibility/a11y-audit';
import { checkConsoleErrors } from '../capabilities/layout/console-errors';
import { checkResponsiveImages } from '../capabilities/layout/responsive-images';
import { ClickObserver } from '../capabilities/interaction/click-observer';
import { mapAllCapabilityResults } from '../report/defect-mappers';
import { generateHealthReport } from '../report/health-report';
import { ReportGenerator } from '../report/generator';
import { generateInteractiveHTMLReport } from '../report/interactive-html-report';

export type TestScope = 'layout' | 'interaction' | 'performance' | 'full' | 'exploratory';

export class UITestEngine {
  private browserManager: BrowserManager;
  private pageManager: PageManager | null = null;
  private stateManager: StateManager;
  private config: SkillConfig;
  private telemetry: Telemetry;
  private degradationLevel: number = 0;
  private results: CapabilityResultMap = {};

  constructor(config: SkillConfig) {
    this.config = config;
    this.browserManager = new BrowserManager(config);
    this.stateManager = new StateManager(config.dataPrefix);
    this.telemetry = {
      phases: {},
      ai_usage: {},
      selector_stats: {},
      memory_peak_mb: 0,
    };
  }

  async initialize(): Promise<void> {
    const startTime = Date.now();
    await this.browserManager.launch(this.config.browserType);
    const instanceId = 'default';
    await this.browserManager.createContext(instanceId, this.config.dataPrefix || 'default');
    const page = await this.browserManager.getPage(instanceId);
    this.pageManager = new PageManager(page, this.config.screenshotDir || './screenshots');
    if (this.config.baseUrl) {
      await this.pageManager.navigateTo(this.config.baseUrl);
    }
    this.telemetry.phases!['initialization'] = Date.now() - startTime;
    this.outputTelemetry('RUNNING');
  }

  async runTest(scope: TestScope): Promise<void> {
    const startTime = Date.now();
    switch (scope) {
      case 'layout':
        await this.runLayoutTests();
        break;
      case 'interaction':
        await this.runInteractionTests();
        break;
      case 'performance':
        await this.runPerformanceTests();
        break;
      case 'full':
        await this.runFullTests();
        break;
      case 'exploratory':
        await this.runExploratoryTests();
        break;
    }
    this.telemetry.phases![`test_${scope}`] = Date.now() - startTime;
  }

  getResults(): CapabilityResultMap {
    return this.results;
  }

  async generateReport(outputDir: string): Promise<{
    summary_path: string;
    health_report_path: string;
    html_report_path: string;
  }> {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const defects = mapAllCapabilityResults(this.results);
    const metrics = this.collectMetrics();
    const environment = {
      name: this.config.baseUrl ? new URL(this.config.baseUrl).hostname : 'unknown',
      base_url: this.config.baseUrl,
      browser: this.config.browserType || 'chromium',
      viewport: this.config.viewport ? `${this.config.viewport.width}x${this.config.viewport.height}` : undefined,
    };

    const healthReport = generateHealthReport(
      { defects, metrics, degradation_level: this.degradationLevel },
      environment,
      this.telemetry,
    );

    const generator = new ReportGenerator(outputDir);
    const { json, md, html } = generator.generateAll(healthReport);

    const screenshots = this.collectScreenshots();
    const diffImages = this.collectDiffImages();
    const htmlContent = generateInteractiveHTMLReport(healthReport, { screenshots, diffImages });
    const htmlReportPath = path.join(outputDir, 'ui_health_report.html');
    fs.writeFileSync(htmlReportPath, htmlContent, 'utf-8');

    return { summary_path: md, health_report_path: json, html_report_path: htmlReportPath };
  }

  async shutdown(): Promise<void> {
    const startTime = Date.now();
    await this.browserManager.closeAll();
    this.stateManager.destroy();
    this.telemetry.phases!['shutdown'] = Date.now() - startTime;
    this.outputTelemetry('COMPLETED');
  }

  getDegradationLevel(): number {
    return this.degradationLevel;
  }

  private collectMetrics(): Record<string, number> {
    const metrics: Record<string, number> = {};
    if (this.results.web_vitals) {
      for (const [name, value] of Object.entries(this.results.web_vitals.p75)) {
        metrics[name] = value;
      }
    }
    if (this.results.console_errors) {
      metrics['console_error_count'] = this.results.console_errors.error_count;
      metrics['console_warning_count'] = this.results.console_errors.warning_count;
    }
    if (this.results.accessibility) {
      metrics['a11y_violation_count'] = this.results.accessibility.violation_count;
      metrics['a11y_pass_count'] = this.results.accessibility.passes;
    }
    if (this.results.click_effects) {
      metrics['click_total'] = this.results.click_effects.length;
      metrics['click_errors'] = this.results.click_effects.filter(r => r.aggregate_status === 'ERROR').length;
      metrics['click_no_response'] = this.results.click_effects.filter(r => r.aggregate_status === 'NO_RESPONSE').length;
    }
    return metrics;
  }

  private collectScreenshots(): Record<string, string> {
    const screenshots: Record<string, string> = {};
    if (this.results.layout_checks) {
      for (const result of this.results.layout_checks) {
        const key = `layout-${result.viewport.name}-${result.viewport.width}x${result.viewport.height}`;
        screenshots[key] = result.screenshot_path;
      }
    }
    if (this.results.cross_viewport) {
      for (const result of this.results.cross_viewport.results) {
        const key = `viewport-${result.viewport.name}`;
        if (result.screenshot_path) screenshots[key] = result.screenshot_path;
      }
    }
    return screenshots;
  }

  private collectDiffImages(): Record<string, { before: string; after: string; diff: string }> {
    const diffImages: Record<string, { before: string; after: string; diff: string }> = {};
    if (this.results.visual_regression) {
      const vr = this.results.visual_regression;
      diffImages['visual-regression'] = {
        before: vr.baseline_path,
        after: vr.current_path,
        diff: vr.diff_path,
      };
    }
    return diffImages;
  }

  private async runLayoutTests(): Promise<void> {
    if (!this.pageManager) {
      throw new Error('Engine not initialized. Call initialize() first.');
    }
    const startTime = Date.now();
    const screenshotPath = await this.pageManager.takeScreenshot('layout-pre-check', { fullPage: true });
    try {
      const baselineDir = this.config.screenshotDir || './screenshots';
      const outputDir = `${baselineDir}/diffs`;
      this.results.visual_regression = await findVisualRegression(screenshotPath, baselineDir, outputDir, {
        threshold: 0.1,
        aiAvailable: this.config.network_boundary_authorized,
      });
    } catch {
      // Baseline missing on first run — expected, continue
    }

    const viewports = [
      { name: 'desktop', width: this.config.viewport?.width || 1280, height: this.config.viewport?.height || 720 },
    ];
    this.results.layout_checks = await checkLayout(
      this.pageManager.getPage(),
      viewports,
      this.config.screenshotDir || './screenshots',
    );

    this.telemetry.phases!['layout_tests'] = Date.now() - startTime;
  }

  private async runInteractionTests(): Promise<void> {
    if (!this.pageManager) {
      throw new Error('Engine not initialized. Call initialize() first.');
    }
    const startTime = Date.now();
    await this.pageManager.waitForStability();
    const page = this.pageManager.getPage();
    const observer = new ClickObserver(page, {
      dimensions: [1, 2, 3, 4, 5, 7, 9],
      timeout: 1500,
    });
    const clickReports: import('../types/click-effect').ClickEffectReport[] = [];
    const clickableSelectors = ['button', 'a[href]', '[role="button"]', 'input[type="submit"]'];
    for (const selector of clickableSelectors) {
      try {
        const element = await page.$(selector);
        if (element) {
          const report = await observer.observeClickEffect(selector);
          clickReports.push(report);
        }
      } catch {
        // Element not interactable, skip
      }
    }
    this.results.click_effects = clickReports;
    this.telemetry.phases!['interaction_tests'] = Date.now() - startTime;
  }

  private async runPerformanceTests(): Promise<void> {
    if (!this.pageManager) {
      throw new Error('Engine not initialized. Call initialize() first.');
    }
    const startTime = Date.now();
    const page = this.pageManager.getPage();
    this.results.web_vitals = await collectWebVitals(page, 3);
    this.results.console_errors = await checkConsoleErrors(page);
    this.telemetry.phases!['performance_tests'] = Date.now() - startTime;
  }

  private async runFullTests(): Promise<void> {
    const layoutStart = Date.now();
    await this.runLayoutTests();
    this.telemetry.phases!['full_layout'] = Date.now() - layoutStart;

    const interactionStart = Date.now();
    await this.runInteractionTests();
    this.telemetry.phases!['full_interaction'] = Date.now() - interactionStart;

    const perfStart = Date.now();
    await this.runPerformanceTests();
    this.telemetry.phases!['full_performance'] = Date.now() - perfStart;

    // Additional capabilities for full scope
    if (this.pageManager) {
      const page = this.pageManager.getPage();
      const a11yStart = Date.now();
      this.results.accessibility = await auditAccessibility(page);
      this.telemetry.phases!['full_accessibility'] = Date.now() - a11yStart;

      const imgStart = Date.now();
      this.results.responsive_images = await checkResponsiveImages(page);
      this.telemetry.phases!['full_responsive_images'] = Date.now() - imgStart;
    }
  }

  private async runExploratoryTests(): Promise<void> {
    if (!this.pageManager) {
      throw new Error('Engine not initialized. Call initialize() first.');
    }
    const startTime = Date.now();
    await this.runInteractionTests();
    await this.runLayoutTests();

    if (this.pageManager) {
      const page = this.pageManager.getPage();
      this.results.accessibility = await auditAccessibility(page);
    }
    this.telemetry.phases!['exploratory_tests'] = Date.now() - startTime;
  }

  private outputTelemetry(status: string): void {
    const output = {
      status,
      timestamp: Date.now(),
      telemetry: this.telemetry,
      degradation_level: this.degradationLevel,
    };
    process.stdout.write(JSON.stringify(output) + '\n');
  }
}