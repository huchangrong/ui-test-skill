import * as fs from 'fs';
import * as path from 'path';
import type { SkillConfig, Telemetry } from '../types';
import type { CapabilityResultMap } from '../types/capability-results';
import { BrowserManager } from './browser-manager';
import { PageManager } from './page-manager';
import { StateManager } from './state-manager';
import { DegradationDetector, DegradationLevel } from '../degradation/detector';
import { DegradationHandler } from '../degradation/handler';
import { findVisualRegression } from '../capabilities/layout/visual-regression';
import { checkLayout } from '../capabilities/layout/check-layout';
import { collectWebVitals } from '../capabilities/performance/web-vitals';
import { auditAccessibility } from '../capabilities/accessibility/a11y-audit';
import { checkConsoleErrors } from '../capabilities/layout/console-errors';
import { checkResponsiveImages } from '../capabilities/layout/responsive-images';
import { ClickObserver } from '../capabilities/interaction/click-observer';
import { crossBrowserCheck } from '../capabilities/cross-platform/cross-browser';
import { crossViewportCheck } from '../capabilities/cross-platform/cross-viewport';
import { PreClickCheck } from '../capabilities/interaction/pre-click-check';
import { mapAllCapabilityResults } from '../report/defect-mappers';
import { generateHealthReport } from '../report/health-report';
import { ReportGenerator } from '../report/generator';
import { generateInteractiveHTMLReport } from '../report/interactive-html-report';
import { MemoryMonitor } from '../telemetry/memory-monitor';

export type TestScope = 'layout' | 'interaction' | 'performance' | 'full' | 'deep' | 'exploratory';

export class UITestEngine {
  private browserManager: BrowserManager;
  private pageManager: PageManager | null = null;
  private stateManager: StateManager;
  private config: SkillConfig;
  private telemetry: Telemetry;
  private degradationLevel: number = 0;
  private degradationDetector: DegradationDetector;
  private degradationHandler: DegradationHandler;
  private degradationAction: string = 'enable_all_capabilities';
  private memoryMonitor: MemoryMonitor;
  private results: CapabilityResultMap = {};

  constructor(config: SkillConfig) {
    this.config = config;
    this.browserManager = new BrowserManager(config);
    this.stateManager = new StateManager(config.dataPrefix);
    this.degradationDetector = new DegradationDetector(this.config.ai_endpoints);
    this.degradationHandler = new DegradationHandler();
    this.memoryMonitor = new MemoryMonitor();
    this.telemetry = {
      phases: {},
      ai_usage: {},
      selector_stats: {},
      memory_peak_mb: 0,
    };
  }

  private ensurePhases(): Record<string, number> {
    if (!this.telemetry.phases) {
      this.telemetry.phases = {};
    }
    return this.telemetry.phases;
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

    const degradationStart = Date.now();
    try {
      const targetUrl = this.config.baseUrl || '';
      if (this.config.skipTargetReachabilityCheck) {
        const level = await this.degradationDetector.detect();
        this.degradationLevel = level as number;
      } else {
        const level = targetUrl
          ? await this.degradationDetector.detectWithTarget(targetUrl)
          : await this.degradationDetector.detect();
        this.degradationLevel = level as number;
      }
      const action = this.degradationHandler.handle(this.degradationLevel);
      this.degradationAction = action.action;
      this.ensurePhases()['degradation_detection'] = Date.now() - degradationStart;
    } catch {
      this.degradationLevel = DegradationLevel.L1 as number;
      this.degradationAction = 'degrade_to_rule_engine';
    }

    this.ensurePhases()['initialization'] = Date.now() - startTime;
    this.memoryMonitor.startMonitoring(2000);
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
      case 'deep':
        await this.runDeepTests();
        break;
      case 'exploratory':
        await this.runExploratoryTests();
        break;
    }
    this.ensurePhases()[`test_${scope}`] = Date.now() - startTime;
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

    this.telemetry.memory_peak_mb = Math.round(this.memoryMonitor.getPeak() * 100) / 100;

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
    this.memoryMonitor.stopMonitoring();
    this.telemetry.memory_peak_mb = Math.round(this.memoryMonitor.getPeak() * 100) / 100;
    await this.browserManager.closeAll();
    this.stateManager.destroy();
    this.ensurePhases()['shutdown'] = Date.now() - startTime;
    this.outputTelemetry('COMPLETED');
  }

  getDegradationLevel(): number {
    return this.degradationLevel;
  }

  getDegradationAction(): string {
    return this.degradationAction;
  }

  getDegradationChecks() {
    return this.degradationDetector.getChecks();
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
        aiAvailable: this.degradationLevel < 2 && this.config.network_boundary_authorized,
      });
    } catch {
    }

    const viewports = [
      { name: 'desktop', width: this.config.viewport?.width || 1280, height: this.config.viewport?.height || 720 },
    ];
    this.results.layout_checks = await checkLayout(
      this.pageManager.getPage(),
      viewports,
      this.config.screenshotDir || './screenshots',
    );

    this.ensurePhases()['layout_tests'] = Date.now() - startTime;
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
      timeout: 1000,
    });
    const clickReports: import('../types/click-effect').ClickEffectReport[] = [];
    const clickableSelectors = ['button', 'a[href]', '[role="button"]', 'input[type="submit"]', 'input[type="button"]'];
    const maxClicksPerType = 5;
    const maxTotalClicks = 20;
    
    for (const selector of clickableSelectors) {
      if (clickReports.length >= maxTotalClicks) break;
      try {
        const elements = await page.$$(selector);
        const elementsToClick = elements.slice(0, Math.min(elements.length, maxClicksPerType, maxTotalClicks - clickReports.length));
        
        for (let i = 0; i < elementsToClick.length; i++) {
          try {
            const specificSelector = `${selector}:nth-of-type(${i + 1})`;
            const report = await observer.observeClickEffect(specificSelector);
            clickReports.push(report);
            
            await page.waitForTimeout(300);
          } catch {
          }
        }
      } catch {
      }
    }
    this.results.click_effects = clickReports;
    this.ensurePhases()['interaction_tests'] = Date.now() - startTime;
  }

  private async runPerformanceTests(): Promise<void> {
    if (!this.pageManager) {
      throw new Error('Engine not initialized. Call initialize() first.');
    }
    const startTime = Date.now();
    const page = this.pageManager.getPage();
    this.results.web_vitals = await collectWebVitals(page, 2);
    this.results.console_errors = await checkConsoleErrors(page);
    this.ensurePhases()['performance_tests'] = Date.now() - startTime;
  }

  private async runFullTests(): Promise<void> {
    const layoutStart = Date.now();
    await this.runLayoutTests();
    this.ensurePhases()['full_layout'] = Date.now() - layoutStart;

    const interactionStart = Date.now();
    await this.runInteractionTests();
    this.ensurePhases()['full_interaction'] = Date.now() - interactionStart;

    const perfStart = Date.now();
    await this.runPerformanceTests();
    this.ensurePhases()['full_performance'] = Date.now() - perfStart;

    if (this.pageManager) {
      const page = this.pageManager.getPage();
      const a11yStart = Date.now();
      this.results.accessibility = await auditAccessibility(page);
      this.ensurePhases()['full_accessibility'] = Date.now() - a11yStart;

      const imgStart = Date.now();
      this.results.responsive_images = await checkResponsiveImages(page);
      this.ensurePhases()['full_responsive_images'] = Date.now() - imgStart;
    }
  }

  private async runDeepTests(): Promise<void> {
    if (!this.pageManager) {
      throw new Error('Engine not initialized. Call initialize() first.');
    }

    const layoutStart = Date.now();
    await this.runLayoutTests();
    this.ensurePhases()['deep_layout'] = Date.now() - layoutStart;

    const interactionStart = Date.now();
    await this.runInteractionTests();
    this.ensurePhases()['deep_interaction'] = Date.now() - interactionStart;

    const perfStart = Date.now();
    await this.runPerformanceTests();
    this.ensurePhases()['deep_performance'] = Date.now() - perfStart;

    const page = this.pageManager.getPage();

    try {
      await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
    } catch {}

    const a11yStart = Date.now();
    this.results.accessibility = await auditAccessibility(page);
    this.ensurePhases()['deep_accessibility'] = Date.now() - a11yStart;

    const imgStart = Date.now();
    this.results.responsive_images = await checkResponsiveImages(page);
    this.ensurePhases()['deep_responsive_images'] = Date.now() - imgStart;

    const viewportStart = Date.now();
    const viewportScreenshotDir = this.config.screenshotDir
      ? path.join(this.config.screenshotDir, 'viewports')
      : './screenshots/viewports';
    this.results.cross_viewport = await crossViewportCheck(page, [
      { name: 'desktop', width: 1280, height: 720 },
      { name: 'tablet', width: 768, height: 1024 },
      { name: 'mobile', width: 375, height: 667 },
    ], viewportScreenshotDir);
    this.ensurePhases()['deep_cross_viewport'] = Date.now() - viewportStart;

    if (this.degradationLevel < 3) {
      const browserStart = Date.now();
      this.results.cross_browser = await crossBrowserCheck(
        page.url(),
        ['chromium'],
        async (testPage: import('playwright').Page) => {
          await testPage.waitForLoadState('domcontentloaded');
        }
      );
      this.ensurePhases()['deep_cross_browser'] = Date.now() - browserStart;
    }

    const preClickStart = Date.now();
    const preClickChecker = new PreClickCheck();
    const selectors = ['a[href]', 'button', '[role="button"]'];
    const elementStates: import('../types').PreClickValidation[] = [];
    for (const sel of selectors) {
      try {
        const el = await page.$(sel);
        if (el) {
          const validation = await preClickChecker.check(sel, page);
          elementStates.push(validation);
        }
      } catch {
      }
    }
    this.results.element_state = elementStates;
    this.ensurePhases()['deep_element_state'] = Date.now() - preClickStart;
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
    this.ensurePhases()['exploratory_tests'] = Date.now() - startTime;
  }

  private outputTelemetry(status: string): void {
    const output = {
      status,
      timestamp: Date.now(),
      telemetry: this.telemetry,
      degradation_level: this.degradationLevel,
    };
    process.stdout.write(JSON.stringify(output) + '\n');

    const logDir = this.config.screenshotDir
      ? path.join(path.dirname(this.config.screenshotDir), 'logs')
      : './logs';

    fs.mkdir(logDir, { recursive: true }, (mkdirErr) => {
      if (mkdirErr) return;
      const logFile = path.join(logDir, `telemetry-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFile(logFile, JSON.stringify(output, null, 2), 'utf-8', () => {});

      const historyFile = path.join(logDir, 'telemetry-history.jsonl');
      fs.appendFile(historyFile, JSON.stringify(output) + '\n', 'utf-8', () => {});
    });
  }
}
