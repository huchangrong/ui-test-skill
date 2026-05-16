export interface AIDecision {
  should_use_ai: boolean;
  method: 'rule_based' | 'ai_visual' | 'none';
  reason: string;
  budget_remaining: number;
}

export class AIDecisionMatrix {
  private visualLocationCalls: number = 0;
  private layoutDiffCalls: number = 0;
  private assertionCalls: number = 0;
  private readonly VISUAL_LOCATION_BUDGET = 3;
  private readonly LAYOUT_DIFF_BUDGET = Infinity;
  private readonly ASSERTION_BUDGET = 5;
  private networkAuthorized: boolean = false;

  decideSelectorHealing(context: {
    selectorNotFound: boolean;
    domStable: boolean;
    hasText: boolean;
  }): AIDecision {
    if (!context.selectorNotFound) {
      return {
        should_use_ai: false,
        method: 'none',
        reason: 'Selector found, no healing needed',
        budget_remaining: this.VISUAL_LOCATION_BUDGET - this.visualLocationCalls,
      };
    }

    if (context.domStable && context.hasText) {
      return {
        should_use_ai: false,
        method: 'rule_based',
        reason: 'DOM stable with text content, rule-based healing sufficient',
        budget_remaining: this.VISUAL_LOCATION_BUDGET - this.visualLocationCalls,
      };
    }

    const budgetRemaining = this.VISUAL_LOCATION_BUDGET - this.visualLocationCalls;
    if (budgetRemaining > 0 && this.networkAuthorized) {
      this.visualLocationCalls++;
      return {
        should_use_ai: true,
        method: 'ai_visual',
        reason: 'Dynamic rendering without text, AI visual location required',
        budget_remaining: this.VISUAL_LOCATION_BUDGET - this.visualLocationCalls,
      };
    }

    return {
      should_use_ai: false,
      method: 'rule_based',
      reason: 'AI visual budget exhausted or network not authorized, degrading to rule-based',
      budget_remaining: 0,
    };
  }

  decideLayoutDiff(diffPercentage: number, aiAvailable: boolean): AIDecision {
    if (diffPercentage < 2) {
      return {
        should_use_ai: false,
        method: 'none',
        reason: 'Diff below threshold, pixel comparison sufficient',
        budget_remaining: this.LAYOUT_DIFF_BUDGET === Infinity ? Infinity : this.LAYOUT_DIFF_BUDGET - this.layoutDiffCalls,
      };
    }

    if (diffPercentage > 5 && aiAvailable && this.networkAuthorized) {
      this.layoutDiffCalls++;
      return {
        should_use_ai: true,
        method: 'ai_visual',
        reason: 'Significant layout diff, AI visual analysis recommended',
        budget_remaining: this.LAYOUT_DIFF_BUDGET === Infinity ? Infinity : this.LAYOUT_DIFF_BUDGET - this.layoutDiffCalls,
      };
    }

    return {
      should_use_ai: false,
      method: 'rule_based',
      reason: 'Borderline diff or AI unavailable, pixel comparison used',
      budget_remaining: this.LAYOUT_DIFF_BUDGET === Infinity ? Infinity : this.LAYOUT_DIFF_BUDGET - this.layoutDiffCalls,
    };
  }

  decideAssertion(scriptAssertionFailed: boolean, hasClearExpectation: boolean): AIDecision {
    if (!scriptAssertionFailed) {
      return {
        should_use_ai: false,
        method: 'none',
        reason: 'Assertion passed, no AI needed',
        budget_remaining: this.ASSERTION_BUDGET - this.assertionCalls,
      };
    }

    if (hasClearExpectation) {
      return {
        should_use_ai: false,
        method: 'rule_based',
        reason: 'Clear expectation available, rule-based assertion sufficient',
        budget_remaining: this.ASSERTION_BUDGET - this.assertionCalls,
      };
    }

    const budgetRemaining = this.ASSERTION_BUDGET - this.assertionCalls;
    if (budgetRemaining > 0 && this.networkAuthorized) {
      this.assertionCalls++;
      return {
        should_use_ai: true,
        method: 'ai_visual',
        reason: 'Assertion failed without clear expectation, AI perception needed',
        budget_remaining: this.ASSERTION_BUDGET - this.assertionCalls,
      };
    }

    return {
      should_use_ai: false,
      method: 'rule_based',
      reason: 'AI assertion budget exhausted or network not authorized, skipping AI perception',
      budget_remaining: 0,
    };
  }

  authorizeNetwork(): void {
    this.networkAuthorized = true;
  }

  denyNetwork(): void {
    this.networkAuthorized = false;
  }

  isNetworkAuthorized(): boolean {
    return this.networkAuthorized;
  }

  getUsageStats(): { visual_location: number; layout_diff: number; assertion: number; total: number } {
    return {
      visual_location: this.visualLocationCalls,
      layout_diff: this.layoutDiffCalls,
      assertion: this.assertionCalls,
      total: this.visualLocationCalls + this.layoutDiffCalls + this.assertionCalls,
    };
  }

  resetBudgets(): void {
    this.visualLocationCalls = 0;
    this.layoutDiffCalls = 0;
    this.assertionCalls = 0;
  }
}
