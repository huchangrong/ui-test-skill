import { ElementHandle } from 'playwright';
import { Intent, SemanticConstraints } from '../types';

export interface IntentVerification {
  intent: Intent;
  selector: string;
  preserved: boolean;
  checks: { constraint: string; passed: boolean }[];
  confidence: number;
}

export class IntentKeeper {
  async verifyIntent(intent: Intent, selector: string, element: ElementHandle): Promise<IntentVerification> {
    const checks: { constraint: string; passed: boolean }[] = [];
    let passedCount = 0;
    let totalChecks = 0;

    if (intent.positional_hint) {
      totalChecks++;
      const positionalResult = await this.checkPositionalHint(intent, element);
      checks.push({ constraint: 'positional_hint', passed: positionalResult });
      if (positionalResult) passedCount++;
    }

    if (intent.expected_outcome) {
      totalChecks++;
      const outcomeResult = await this.checkExpectedOutcome(intent, element);
      checks.push({ constraint: 'expected_outcome', passed: outcomeResult });
      if (outcomeResult) passedCount++;
    }

    if (intent.business_context) {
      totalChecks++;
      const scopeResult = intent.scope !== undefined;
      checks.push({ constraint: 'business_context_scope', passed: scopeResult });
      if (scopeResult) passedCount++;
    }

    const confidence = totalChecks > 0 ? passedCount / totalChecks : 1.0;
    const preserved = totalChecks === 0 || confidence >= 0.5;

    return {
      intent,
      selector,
      preserved,
      checks,
      confidence,
    };
  }

  private async checkPositionalHint(intent: Intent, element: ElementHandle): Promise<boolean> {
    if (!intent.positional_hint) return false;

    const box = await element.boundingBox();
    if (!box) return false;

    const viewport = await element.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }));

    const hint = intent.positional_hint.toLowerCase();

    if (hint.includes('top') && box.y < viewport.height / 3) return true;
    if (hint.includes('bottom') && box.y > (viewport.height * 2) / 3) return true;
    if (hint.includes('left') && box.x < viewport.width / 3) return true;
    if (hint.includes('right') && box.x > (viewport.width * 2) / 3) return true;
    if (hint.includes('center') || hint.includes('middle')) {
      if (box.x > viewport.width / 3 && box.x < (viewport.width * 2) / 3) return true;
    }

    return false;
  }

  private async checkExpectedOutcome(intent: Intent, element: ElementHandle): Promise<boolean> {
    if (!intent.expected_outcome) return false;

    const tagName = await element.evaluate((el: Element) => el.tagName.toLowerCase());
    const outcome = intent.expected_outcome.toLowerCase();

    if (outcome.includes('click') && ['button', 'a', 'input'].includes(tagName)) return true;
    if (outcome.includes('input') && ['input', 'textarea', 'select'].includes(tagName)) return true;
    if (outcome.includes('navigate') && tagName === 'a') return true;
    if (outcome.includes('submit') && (tagName === 'button' || (tagName === 'input'))) return true;

    return false;
  }

  private async checkSemanticConstraints(constraints: SemanticConstraints, element: ElementHandle): Promise<boolean> {
    if (constraints.role) {
      const role = await element.getAttribute('role');
      const tagName = await element.evaluate((el: Element) => el.tagName.toLowerCase());
      if (role !== constraints.role && tagName !== constraints.role) return false;
    }

    if (constraints.label_pattern) {
      const ariaLabel = await element.getAttribute('aria-label');
      const textContent = await element.evaluate((el: Element) => el.textContent || '');
      const pattern = new RegExp(constraints.label_pattern, 'i');
      if (!pattern.test(ariaLabel || '') && !pattern.test(textContent)) return false;
    }

    if (constraints.interaction_type) {
      const tagName = await element.evaluate((el) => (el as Element).tagName.toLowerCase());
      const type = await element.getAttribute('type');
      switch (constraints.interaction_type) {
        case 'click':
          if (!['button', 'a'].includes(tagName) && type !== 'submit') return false;
          break;
        case 'input':
          if (!['input', 'textarea'].includes(tagName)) return false;
          break;
        case 'select':
          if (tagName !== 'select') return false;
          break;
        case 'navigation':
          if (tagName !== 'a') return false;
          break;
      }
    }

    return true;
  }

  private async checkMustBeWithin(constraint: string, element: ElementHandle): Promise<boolean> {
    const result = await element.evaluate((el, containerSelector) => {
      const container = document.querySelector(containerSelector);
      if (!container) return false;
      return container.contains(el);
    }, constraint);
    return result;
  }

  private async checkMustNotMatch(constraint: string | string[], element: ElementHandle): Promise<boolean> {
    const patterns = Array.isArray(constraint) ? constraint : [constraint];
    for (const pattern of patterns) {
      const matches = await element.evaluate((el: Element, sel) => {
        try {
          return el.matches(sel);
        } catch {
          return false;
        }
      }, pattern);
      if (matches) return false;
    }
    return true;
  }
}
