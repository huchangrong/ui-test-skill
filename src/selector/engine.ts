import { Page, ElementHandle } from 'playwright';
import { SelectorType, SelectorResult, Intent, HealingConstraints } from '../types';

export class SelectorEngine {
  private async tryDataTestId(page: Page, selector: string): Promise<ElementHandle | null> {
    const testIdMatch = selector.match(/\[data-testid=["']([^"']+)["']\]/);
    if (!testIdMatch) return null;
    const element = await page.$(`[data-testid="${testIdMatch[1]}"]`);
    return element;
  }

  private async tryRoleAria(page: Page, selector: string): Promise<ElementHandle | null> {
    const roleMatch = selector.match(/role=([^\s\]]+)/);
    if (roleMatch) {
      const element = await page.$(`[role="${roleMatch[1]}"]`);
      return element;
    }
    const ariaMatch = selector.match(/\[aria-[a-z]+=["']([^"']+)["']\]/);
    if (ariaMatch) {
      const element = await page.$(selector);
      return element;
    }
    return null;
  }

  private async tryText(page: Page, selector: string): Promise<ElementHandle | null> {
    const textMatch = selector.match(/^text=(.+)$/);
    if (!textMatch) return null;
    const element = await page.$(`text=${textMatch[1]}`);
    return element;
  }

  private async tryCss(page: Page, selector: string): Promise<ElementHandle | null> {
    try {
      const element = await page.$(selector);
      return element;
    } catch {
      return null;
    }
  }

  async resolve(page: Page, selector: string, intent?: Intent): Promise<SelectorResult> {
    const strategies: { type: SelectorType; fn: () => Promise<ElementHandle | null> }[] = [
      { type: SelectorType.DATA_TESTID, fn: () => this.tryDataTestId(page, selector) },
      { type: SelectorType.ROLE, fn: () => this.tryRoleAria(page, selector) },
      { type: SelectorType.TEXT, fn: () => this.tryText(page, selector) },
      { type: SelectorType.CSS, fn: () => this.tryCss(page, selector) },
    ];

    const confidenceMap: Record<SelectorType, number> = {
      [SelectorType.DATA_TESTID]: 1.0,
      [SelectorType.ROLE]: 0.85,
      [SelectorType.TEXT]: 0.7,
      [SelectorType.CSS]: 0.5,
    };

    for (const strategy of strategies) {
      const element = await strategy.fn();
      if (element) {
        return {
          selector,
          type: strategy.type,
          confidence: confidenceMap[strategy.type],
        };
      }
    }

    return {
      selector,
      type: SelectorType.CSS,
      confidence: 0,
    };
  }

  async findBestSelector(page: Page, description: string, constraints?: HealingConstraints): Promise<SelectorResult> {
    const candidates: { selector: string; type: SelectorType; confidence: number }[] = [];

    if (constraints?.must_contain_text) {
      const element = await page.$(`text=${constraints.must_contain_text}`);
      if (element) {
        candidates.push({
          selector: `text=${constraints.must_contain_text}`,
          type: SelectorType.TEXT,
          confidence: 0.7,
        });
      }
    }

    if (constraints?.must_have_attributes) {
      for (const [attr, value] of Object.entries(constraints.must_have_attributes)) {
        if (attr === 'data-testid') {
          const element = await page.$(`[data-testid="${value}"]`);
          if (element) {
            candidates.push({
              selector: `[data-testid="${value}"]`,
              type: SelectorType.DATA_TESTID,
              confidence: 1.0,
            });
          }
        }
        if (attr === 'role') {
          const element = await page.$(`[role="${value}"]`);
          if (element) {
            candidates.push({
              selector: `[role="${value}"]`,
              type: SelectorType.ROLE,
              confidence: 0.85,
            });
          }
        }
      }
    }

    if (constraints?.must_be_within) {
      const container = await page.$(constraints.must_be_within);
      if (container) {
        const textSelector = constraints.must_contain_text
          ? `text=${constraints.must_contain_text}`
          : description;
        const element = await container.$(textSelector);
        if (element) {
          candidates.push({
            selector: `${constraints.must_be_within} >> ${textSelector}`,
            type: SelectorType.CSS,
            confidence: 0.6,
          });
        }
      }
    }

    if (candidates.length === 0) {
      const textElement = await page.$(`text=${description}`);
      if (textElement) {
        candidates.push({
          selector: `text=${description}`,
          type: SelectorType.TEXT,
          confidence: 0.7,
        });
      }
    }

    candidates.sort((a, b) => b.confidence - a.confidence);

    if (candidates.length > 0) {
      return {
        selector: candidates[0].selector,
        type: candidates[0].type,
        confidence: candidates[0].confidence,
      };
    }

    return {
      selector: description,
      type: SelectorType.CSS,
      confidence: 0,
    };
  }
}
