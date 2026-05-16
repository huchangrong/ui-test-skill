export enum DegradationLevel {
  L0 = 0,
  L1 = 1,
  L2 = 2,
  L3 = 3,
  L4 = 4,
  L5 = 5,
}

export interface DegradationCheck {
  level: DegradationLevel;
  reason: string;
  timestamp: string;
}

export class DegradationDetector {
  private currentLevel: DegradationLevel = DegradationLevel.L0;
  private checks: DegradationCheck[] = [];

  async checkAIAvailability(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch('https://api.openai.com/v1/models', {
        method: 'HEAD',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return response.ok || response.status === 401;
    } catch {
      return false;
    }
  }

  async checkTraceGeneration(): Promise<boolean> {
    try {
      const { chromium } = await import('playwright');
      const browser = await chromium.launch({ headless: true });
      const context = await browser.newContext();
      await context.tracing.start({ screenshots: true, snapshots: true });
      await context.tracing.stop();
      await browser.close();
      return true;
    } catch {
      return false;
    }
  }

  async checkBrowserAvailability(
    types: string[]
  ): Promise<{ available: string[]; unavailable: string[] }> {
    const available: string[] = [];
    const unavailable: string[] = [];

    for (const type of types) {
      try {
        const playwright = await import('playwright');
        const browserType = (playwright as Record<string, any>)[type];
        if (!browserType) {
          unavailable.push(type);
          continue;
        }
        const browser = await browserType.launch({ headless: true });
        await browser.close();
        available.push(type);
      } catch {
        unavailable.push(type);
      }
    }

    return { available, unavailable };
  }

  async checkTargetReachability(url: string): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(url, {
        method: 'HEAD',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return response.ok;
    } catch {
      return false;
    }
  }

  async detect(): Promise<DegradationLevel> {
    this.checks = [];
    this.currentLevel = DegradationLevel.L0;

    const aiAvailable = await this.checkAIAvailability();
    if (!aiAvailable) {
      this.currentLevel = DegradationLevel.L1;
      this.checks.push({
        level: DegradationLevel.L1,
        reason: 'AI service unavailable',
        timestamp: new Date().toISOString(),
      });
    }

    const traceAvailable = await this.checkTraceGeneration();
    if (!traceAvailable) {
      this.currentLevel = Math.max(this.currentLevel, DegradationLevel.L2);
      this.checks.push({
        level: DegradationLevel.L2,
        reason: 'Playwright trace generation unavailable',
        timestamp: new Date().toISOString(),
      });
    }

    const browserCheck = await this.checkBrowserAvailability([
      'chromium',
      'firefox',
      'webkit',
    ]);
    if (browserCheck.unavailable.length > 0) {
      this.currentLevel = Math.max(this.currentLevel, DegradationLevel.L3);
      this.checks.push({
        level: DegradationLevel.L3,
        reason: `Browsers unavailable: ${browserCheck.unavailable.join(', ')}`,
        timestamp: new Date().toISOString(),
      });
    }

    return this.currentLevel;
  }

  async detectWithTarget(url: string): Promise<DegradationLevel> {
    await this.detect();

    const targetReachable = await this.checkTargetReachability(url);
    if (!targetReachable) {
      this.currentLevel = DegradationLevel.L4;
      this.checks.push({
        level: DegradationLevel.L4,
        reason: `Target unreachable: ${url}`,
        timestamp: new Date().toISOString(),
      });
    }

    return this.currentLevel;
  }

  markException(reason: string): void {
    this.currentLevel = DegradationLevel.L5;
    this.checks.push({
      level: DegradationLevel.L5,
      reason,
      timestamp: new Date().toISOString(),
    });
  }

  getCurrentLevel(): DegradationLevel {
    return this.currentLevel;
  }

  getChecks(): DegradationCheck[] {
    return [...this.checks];
  }
}
