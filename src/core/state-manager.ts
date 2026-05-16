import type { Page } from 'playwright';
import type { AuthConfig } from '../types';

export class StateManager {
  private credentials: Map<string, string> = new Map();
  private dataPrefix: string;
  private isolatedData: Array<{ key: string; storageType: 'localStorage' | 'sessionStorage' }> = [];

  constructor(dataPrefix?: string) {
    this.dataPrefix = dataPrefix || `ui_test_${Date.now()}_`;
  }

  setCredential(key: string, value: string): void {
    this.credentials.set(key, value);
  }

  getCredential(key: string): string | undefined {
    return this.credentials.get(key);
  }

  clearCredentials(): void {
    this.credentials.clear();
  }

  async injectAuthState(page: Page, authConfig: AuthConfig): Promise<void> {
    const context = page.context();
    if (authConfig.type === 'cookie' && authConfig.cookies) {
      await context.addCookies(
        authConfig.cookies.map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain,
          path: c.path,
        }))
      );
    }
    if (authConfig.type === 'localStorage' && authConfig.localStorage) {
      await page.evaluate((entries) => {
        for (const entry of entries) {
          localStorage.setItem(entry.key, entry.value);
        }
      }, authConfig.localStorage);
    }
    if (authConfig.type === 'header' && authConfig.headers) {
      await page.route('**', (route) => {
        const headers = {
          ...route.request().headers(),
          ...authConfig.headers!,
        };
        route.continue({ headers });
      });
    }
  }

  setDataPrefix(prefix: string): void {
    this.dataPrefix = prefix;
  }

  createIsolatedData(data: Record<string, unknown>): Record<string, unknown> {
    const prefixedData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      const prefixedKey = `${this.dataPrefix}${key}`;
      prefixedData[prefixedKey] = value;
      this.isolatedData.push({ key: prefixedKey, storageType: 'localStorage' });
    }
    return prefixedData;
  }

  async cleanupIsolatedData(page: Page): Promise<void> {
    for (const item of this.isolatedData) {
      await page.evaluate(
        ({ key, storageType }) => {
          if (storageType === 'localStorage') {
            localStorage.removeItem(key);
          } else {
            sessionStorage.removeItem(key);
          }
        },
        { key: item.key, storageType: item.storageType }
      );
    }
    this.isolatedData = [];
  }

  hasCredentialLeakage(output: string): boolean {
    for (const value of this.credentials.values()) {
      if (value && output.includes(value)) {
        return true;
      }
    }
    return false;
  }

  destroy(): void {
    this.credentials.clear();
    this.isolatedData = [];
    this.dataPrefix = '';
  }
}
