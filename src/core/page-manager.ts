import type { Page } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';

export interface PageState {
  url: string;
  title: string;
  viewport: { width: number; height: number } | null;
  cookies: Array<{ name: string; value: string; domain: string; path: string }>;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
}

export class PageManager {
  private page: Page;
  private screenshotDir: string;

  constructor(page: Page, screenshotDir: string) {
    this.page = page;
    this.screenshotDir = screenshotDir;
    if (!fs.existsSync(screenshotDir)) {
      fs.mkdirSync(screenshotDir, { recursive: true });
    }
  }

  async navigateTo(url: string, timeout?: number): Promise<void> {
    await this.page.goto(url, {
      timeout: timeout || 30000,
      waitUntil: 'load',
    });
  }

  async takeScreenshot(name: string, options?: { fullPage?: boolean; clip?: { x: number; y: number; width: number; height: number } }): Promise<string> {
    const filename = `${name}-${Date.now()}.png`;
    const filepath = path.join(this.screenshotDir, filename);
    await this.page.screenshot({
      path: filepath,
      fullPage: options?.fullPage || false,
      clip: options?.clip,
    });
    return filepath;
  }

  async getElementScreenshot(selector: string): Promise<string> {
    const element = await this.page.$(selector);
    if (!element) {
      throw new Error(`Element not found: ${selector}`);
    }
    const filename = `element-${selector.replace(/[^a-zA-Z0-9]/g, '_')}-${Date.now()}.png`;
    const filepath = path.join(this.screenshotDir, filename);
    await element.screenshot({ path: filepath });
    return filepath;
  }

  async waitForStability(timeout?: number): Promise<void> {
    const stabilityTimeout = timeout || 5000;
    const mutationPromise = this.page.evaluate((t) => {
      return new Promise<void>((resolve) => {
        let timeoutId: ReturnType<typeof setTimeout>;
        const observer = new MutationObserver(() => {
          clearTimeout(timeoutId);
          timeoutId = setTimeout(() => {
            observer.disconnect();
            resolve();
          }, 500);
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
        });
        timeoutId = setTimeout(() => {
          observer.disconnect();
          resolve();
        }, t);
      });
    }, stabilityTimeout);
    await Promise.race([
      mutationPromise,
      this.page.waitForLoadState('networkidle', { timeout: stabilityTimeout }).catch(() => {}),
    ]);
  }

  async getPageState(): Promise<PageState> {
    const url = this.page.url();
    const title = await this.page.title();
    const viewport = this.page.viewportSize();
    const context = this.page.context();
    const cookies = await context.cookies();
    const storageData = await this.page.evaluate(() => {
      const ls: Record<string, string> = {};
      const ss: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) ls[key] = localStorage.getItem(key) || '';
      }
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key) ss[key] = sessionStorage.getItem(key) || '';
      }
      return { localStorage: ls, sessionStorage: ss };
    });
    return {
      url,
      title,
      viewport,
      cookies: cookies.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path,
      })),
      localStorage: storageData.localStorage,
      sessionStorage: storageData.sessionStorage,
    };
  }

  getPage(): Page {
    return this.page;
  }

  async executeScript<T>(script: string): Promise<T> {
    return await this.page.evaluate(script);
  }

  async collectDOMSnapshot(): Promise<Record<string, unknown> | null> {
    return await this.page.evaluate(() => {
      function serializeNode(node: Node, depth: number): Record<string, unknown> | null {
        if (depth > 15) return null;
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent?.trim();
          if (!text) return null;
          return { type: 'text', content: text };
        }
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as Element;
          const result: Record<string, unknown> = {
            type: 'element',
            tag: el.tagName.toLowerCase(),
          };
          const attrs: Record<string, string> = {};
          for (const attr of Array.from(el.attributes)) {
            attrs[attr.name] = attr.value;
          }
          if (Object.keys(attrs).length > 0) {
            result['attributes'] = attrs;
          }
          const children: Array<Record<string, unknown>> = [];
          for (const child of Array.from(el.childNodes)) {
            const serialized = serializeNode(child, depth + 1);
            if (serialized) children.push(serialized);
          }
          if (children.length > 0) {
            result['children'] = children;
          }
          const rect = el.getBoundingClientRect();
          result['bounds'] = {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
          return result;
        }
        return null;
      }
      const root = document.documentElement;
      return serializeNode(root, 0);
    });
  }
}
