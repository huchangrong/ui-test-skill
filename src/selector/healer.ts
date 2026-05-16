import { Page } from 'playwright';
import { SelectorType, HealingConstraints, Intent } from '../types';

export interface HealingCandidate {
  selector: string;
  type: SelectorType;
  confidence: number;
  source: string;
}

export interface HealingResult {
  original_selector: string;
  healed_selector: string;
  confidence: number;
  healing_method: 'rule_based' | 'ai_visual';
  candidates: HealingCandidate[];
  intent_preserved: boolean;
}

export class SelectorHealer {
  constructor(private constraints?: HealingConstraints) {}

  async heal(page: Page, failedSelector: string, domSnapshot: any, intent?: Intent): Promise<HealingResult> {
    const candidates: HealingCandidate[] = [];
    let isDomStable = false;
    let hasText = false;

    if (domSnapshot?.root) {
      isDomStable = this.isDomStable(domSnapshot);
      hasText = this.hasTextContent(domSnapshot);
    }

    if (intent?.description) {
      const textCandidates = await this.searchByText(page, intent.description);
      candidates.push(...textCandidates);
    }

    if (this.constraints) {
      const constraintCandidates = await this.searchByConstraints(page, this.constraints);
      candidates.push(...constraintCandidates);
    }

    if (this.constraints?.must_have_attributes) {
      const attrCandidates = await this.searchByAttributes(
        page,
        Object.entries(this.constraints.must_have_attributes).map(([k, v]) => `${k}=${v}`)
      );
      candidates.push(...attrCandidates);
    }

    candidates.sort((a, b) => b.confidence - a.confidence);

    const healingMethod: 'rule_based' | 'ai_visual' = isDomStable && hasText ? 'rule_based' : 'ai_visual';

    if (candidates.length > 0) {
      const best = candidates[0];
      return {
        original_selector: failedSelector,
        healed_selector: best.selector,
        confidence: best.confidence,
        healing_method: healingMethod,
        candidates,
        intent_preserved: true,
      };
    }

    return {
      original_selector: failedSelector,
      healed_selector: failedSelector,
      confidence: 0,
      healing_method: healingMethod,
      candidates: [],
      intent_preserved: false,
    };
  }

  private async searchByConstraints(page: Page, constraints: HealingConstraints): Promise<HealingCandidate[]> {
    const candidates: HealingCandidate[] = [];

    if (constraints.must_contain_text) {
      const textCandidates = await this.searchByText(page, constraints.must_contain_text);
      for (const candidate of textCandidates) {
        if (this.validateConstraints(candidate, constraints)) {
          candidates.push(candidate);
        }
      }
    }

    if (constraints.must_have_attributes) {
      const attrs = Object.entries(constraints.must_have_attributes).map(([k, v]) => `${k}=${v}`);
      const attrCandidates = await this.searchByAttributes(page, attrs);
      for (const candidate of attrCandidates) {
        if (this.validateConstraints(candidate, constraints)) {
          candidates.push(candidate);
        }
      }
    }

    if (constraints.fallback_chain) {
      for (const fallbackSelector of constraints.fallback_chain) {
        const element = await page.$(fallbackSelector);
        if (element) {
          const candidate: HealingCandidate = {
            selector: fallbackSelector,
            type: this.inferSelectorType(fallbackSelector),
            confidence: 0.5,
            source: 'fallback_chain',
          };
          if (this.validateConstraints(candidate, constraints)) {
            candidates.push(candidate);
          }
        }
      }
    }

    return candidates;
  }

  private async searchByText(page: Page, text: string): Promise<HealingCandidate[]> {
    const candidates: HealingCandidate[] = [];
    const element = await page.$(`text=${text}`);
    if (element) {
      candidates.push({
        selector: `text=${text}`,
        type: SelectorType.TEXT,
        confidence: 0.7,
        source: 'text_search',
      });
    }

    const partialElement = await page.$(`text=/${text}/i`);
    if (partialElement) {
      candidates.push({
        selector: `text=/${text}/i`,
        type: SelectorType.TEXT,
        confidence: 0.6,
        source: 'text_partial_search',
      });
    }

    return candidates;
  }

  private async searchByAttributes(page: Page, attrs: string[]): Promise<HealingCandidate[]> {
    const candidates: HealingCandidate[] = [];

    for (const attr of attrs) {
      const [key, value] = attr.split('=');

      if (key === 'data-testid') {
        const element = await page.$(`[data-testid="${value}"]`);
        if (element) {
          candidates.push({
            selector: `[data-testid="${value}"]`,
            type: SelectorType.DATA_TESTID,
            confidence: 1.0,
            source: 'attribute_search',
          });
        }
      }

      if (key === 'role') {
        const element = await page.$(`[role="${value}"]`);
        if (element) {
          candidates.push({
            selector: `[role="${value}"]`,
            type: SelectorType.ROLE,
            confidence: 0.85,
            source: 'attribute_search',
          });
        }
      }

      try {
        const element = await page.$(`[${key}="${value}"]`);
        if (element) {
          candidates.push({
            selector: `[${key}="${value}"]`,
            type: SelectorType.CSS,
            confidence: 0.5,
            source: 'attribute_search',
          });
        }
      } catch {
        // skip invalid selectors
      }
    }

    return candidates;
  }

  private validateConstraints(candidate: HealingCandidate, constraints: HealingConstraints): boolean {
    if (constraints.must_not_match) {
      for (const pattern of constraints.must_not_match) {
        if (candidate.selector.includes(pattern)) {
          return false;
        }
      }
    }
    return true;
  }

  private isDomStable(snapshot: any): boolean {
    if (!snapshot?.root) return false;
    return snapshot.node_count > 0;
  }

  private hasTextContent(snapshot: any): boolean {
    if (!snapshot?.root) return false;
    return this.nodeHasText(snapshot.root);
  }

  private nodeHasText(node: any): boolean {
    if (node.text && node.text.trim().length > 0) return true;
    if (node.children) {
      for (const child of node.children) {
        if (this.nodeHasText(child)) return true;
      }
    }
    return false;
  }

  private inferSelectorType(selector: string): SelectorType {
    if (selector.includes('data-testid')) return SelectorType.DATA_TESTID;
    if (selector.includes('role=')) return SelectorType.ROLE;
    if (selector.startsWith('text=')) return SelectorType.TEXT;
    return SelectorType.CSS;
  }
}
