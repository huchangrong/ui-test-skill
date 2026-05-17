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
  private openaiBaseUrl: string;
  private cachedPlaywright: Record<string, any> | null = null;
  private aiAvailabilityCache: { result: boolean; timestamp: number } | null = null;
  private static AI_CACHE_TTL = 30000;

  constructor(aiEndpoints?: { openai_base_url?: string }) {
    this.openaiBaseUrl = aiEndpoints?.openai_base_url || process.env.OPENAI_BASE_URL || 'https://api.openai.com';
  }

  private async getPlaywright(): Promise<Record<string, any> | null> {
    if (this.cachedPlaywright !== null) return this.cachedPlaywright;
    try {
      this.cachedPlaywright = await import('playwright') as any;
      return this.cachedPlaywright;
    } catch {
      this.cachedPlaywright = null;
      return null;
    }
  }

  async checkAIAvailability(): Promise<boolean> {
    if (this.aiAvailabilityCache && Date.now() - this.aiAvailabilityCache.timestamp < DegradationDetector.AI_CACHE_TTL) {
      return this.aiAvailabilityCache.result;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      const response = await fetch(`${this.openaiBaseUrl}/v1/models`, {
        method: 'HEAD',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const result = response.ok || response.status === 401;
      this.aiAvailabilityCache = { result, timestamp: Date.now() };
      return result;
    } catch {
      this.aiAvailabilityCache = { result: false, timestamp: Date.now() };
      return false;
    }
  }

  async checkTraceGeneration(): Promise<boolean> {
    try {
      const playwright = await this.getPlaywright();
      if (!playwright) return false;
      const chromium = playwright.chromium;
      if (!chromium) return false;
      const execPath = chromium.executablePath();
      if (!execPath) return false;
      const fs = await import('fs');
      return fs.existsSync(execPath);
    } catch {
      return false;
    }
  }

  async checkBrowserAvailability(
    types: string[]
  ): Promise<{ available: string[]; unavailable: string[] }> {
    const available: string[] = [];
    const unavailable: string[] = [];

    const playwright = await this.getPlaywright();

    for (const type of types) {
      try {
        if (!playwright) {
          unavailable.push(type);
          continue;
        }
        const browserType = playwright[type];
        if (!browserType) {
          unavailable.push(type);
          continue;
        }
        const execPath = browserType.executablePath();
        if (!execPath) {
          unavailable.push(type);
          continue;
        }
        const fs = await import('fs');
        if (fs.existsSync(execPath)) {
          available.push(type);
        } else {
          unavailable.push(type);
        }
      } catch {
        unavailable.push(type);
      }
    }

    return { available, unavailable };
  }

  async checkTargetReachability(url: string): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        redirect: 'follow',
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

    const [aiAvailable, traceAvailable, browserCheck] = await Promise.all([
      this.checkAIAvailability(),
      this.checkTraceGeneration(),
      this.checkBrowserAvailability(['chromium']),
    ]);

    if (!aiAvailable) {
      this.currentLevel = DegradationLevel.L1;
      this.checks.push({
        level: DegradationLevel.L1,
        reason: 'AI service unavailable',
        timestamp: new Date().toISOString(),
      });
    }

    if (!traceAvailable) {
      this.currentLevel = Math.max(this.currentLevel, DegradationLevel.L2);
      this.checks.push({
        level: DegradationLevel.L2,
        reason: 'Playwright trace generation unavailable',
        timestamp: new Date().toISOString(),
      });
    }

    if (browserCheck.unavailable.length > 0) {
      this.currentLevel = Math.max(this.currentLevel, DegradationLevel.L3);
      this.checks.push({
        level: DegradationLevel.L3,
        reason: `Primary browser unavailable: ${browserCheck.unavailable.join(', ')}`,
        timestamp: new Date().toISOString(),
      });
    }

    return this.currentLevel;
  }

  async detectWithTarget(url: string): Promise<DegradationLevel> {
    const [baseLevel, targetReachable] = await Promise.all([
      this.detect(),
      this.checkTargetReachability(url),
    ]);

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
