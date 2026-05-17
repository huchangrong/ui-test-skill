import type { SkillConfig } from '../types';

export class CredentialManager {
  private store: Map<string, string> = new Map();
  private destroyed: boolean = false;

  set(key: string, value: string): void {
    if (this.destroyed) {
      throw new Error('CredentialManager has been destroyed');
    }
    this.store.set(key, value);
  }

  get(key: string): string | undefined {
    if (this.destroyed) {
      return undefined;
    }
    return this.store.get(key);
  }

  has(key: string): boolean {
    if (this.destroyed) {
      return false;
    }
    return this.store.has(key);
  }

  delete(key: string): boolean {
    if (this.destroyed) {
      return false;
    }
    return this.store.delete(key);
  }

  clear(): void {
    if (this.destroyed) {
      return;
    }
    this.store.clear();
  }

  destroy(): void {
    this.store.clear();
    this.destroyed = true;
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  injectFromGitHubActions(secrets: Record<string, string>): void {
    if (this.destroyed) {
      throw new Error('CredentialManager has been destroyed');
    }
    for (const [key, value] of Object.entries(secrets)) {
      if ((key.startsWith('GITHUB_') || key.startsWith('INPUT_')) && !key.startsWith('_')) {
        this.store.set(key, value);
      }
    }
  }

  injectFromVault(vaultData: { data: Record<string, string> }): void {
    if (this.destroyed) {
      throw new Error('CredentialManager has been destroyed');
    }
    for (const [key, value] of Object.entries(vaultData.data)) {
      this.store.set(key, value);
    }
  }

  sanitizeOutput(output: string): string {
    if (this.destroyed) {
      return output;
    }
    let sanitized = output;
    for (const value of this.store.values()) {
      if (value && value.length > 0) {
        try {
          const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escaped, 'g');
          sanitized = sanitized.replace(regex, '[REDACTED]');
        } catch {
          sanitized = sanitized.split(value).join('[REDACTED]');
        }
      }
    }
    return sanitized;
  }

  checkForLeaks(output: string): { hasLeak: boolean; leakedKeys: string[] } {
    if (this.destroyed) {
      return { hasLeak: false, leakedKeys: [] };
    }
    const leakedKeys: string[] = [];
    for (const [key, value] of this.store.entries()) {
      if (value && value.length > 0 && output.includes(value)) {
        leakedKeys.push(key);
      }
    }
    return { hasLeak: leakedKeys.length > 0, leakedKeys };
  }
}
