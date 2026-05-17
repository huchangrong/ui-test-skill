import { chromium, webkit, firefox, type Browser, type BrowserContext, type Page } from 'playwright';
import type { SkillConfig } from '../types';

export class BrowserManager {
  private browser: Browser | null = null;
  private contexts: Map<string, BrowserContext> = new Map();
  private activePages: Map<string, Page> = new Map();
  private dataPrefixes: Map<string, string> = new Map();
  private config: SkillConfig;

  constructor(config: SkillConfig) {
    this.config = config;
  }

  async launch(browserType?: 'chromium' | 'webkit' | 'firefox'): Promise<void> {
    const type = browserType || this.config.browserType || 'chromium';
    const launchOptions = {
      headless: this.config.headless !== false,
    };
    switch (type) {
      case 'webkit':
        this.browser = await webkit.launch(launchOptions);
        break;
      case 'firefox':
        this.browser = await firefox.launch(launchOptions);
        break;
      default:
        this.browser = await chromium.launch(launchOptions);
        break;
    }
  }

  async createContext(instanceId: string, dataPrefix: string): Promise<BrowserContext> {
    if (!this.browser) {
      throw new Error('Browser not launched. Call launch() first.');
    }
    if (this.contexts.has(instanceId)) {
      return this.contexts.get(instanceId)!;
    }
    const context = await this.browser.newContext({
      viewport: this.config.viewport || { width: 1280, height: 720 },
    });
    this.contexts.set(instanceId, context);
    this.dataPrefixes.set(instanceId, dataPrefix);
    context.on('close', () => {
      this.contexts.delete(instanceId);
      this.activePages.delete(instanceId);
      this.dataPrefixes.delete(instanceId);
    });
    return context;
  }

  async getPage(instanceId: string): Promise<Page> {
    if (this.activePages.has(instanceId)) {
      return this.activePages.get(instanceId)!;
    }
    const context = this.contexts.get(instanceId);
    if (!context) {
      throw new Error(`No context found for instance: ${instanceId}. Call createContext() first.`);
    }
    const page = await context.newPage();
    this.activePages.set(instanceId, page);
    page.on('close', () => {
      this.activePages.delete(instanceId);
    });
    return page;
  }

  async closeContext(instanceId: string): Promise<void> {
    const context = this.contexts.get(instanceId);
    if (context) {
      await context.close();
    }
  }

  async closeAll(): Promise<void> {
    const contextIds = Array.from(this.contexts.keys());
    await Promise.all(contextIds.map((id) => this.closeContext(id)));
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  getActiveInstanceCount(): number {
    return this.contexts.size;
  }

  isWithinConcurrencyLimits(): boolean {
    const maxInstances = this.config.maxInstances || 4;
    const maxPagesPerInstance = this.config.maxPagesPerInstance || 10;
    if (this.contexts.size >= maxInstances) {
      return false;
    }
    for (const context of this.contexts.values()) {
      if (context.pages().length >= maxPagesPerInstance) {
        return false;
      }
    }
    return true;
  }
}
