import { AIDecisionMatrix, AIDecision } from '../../ai/decision-matrix';

describe('AI Fallback - Decision Matrix', () => {
  let matrix: AIDecisionMatrix;

  beforeEach(() => {
    matrix = new AIDecisionMatrix();
  });

  describe('rule-based priority', () => {
    it('should use rule_based when selector not found but DOM stable with text', () => {
      const decision = matrix.decideSelectorHealing({
        selectorNotFound: true,
        domStable: true,
        hasText: true,
      });
      expect(decision.method).toBe('rule_based');
      expect(decision.should_use_ai).toBe(false);
    });

    it('should use none when selector is found', () => {
      const decision = matrix.decideSelectorHealing({
        selectorNotFound: false,
        domStable: true,
        hasText: true,
      });
      expect(decision.method).toBe('none');
      expect(decision.should_use_ai).toBe(false);
    });

    it('should use rule_based for layout diff below 2%', () => {
      const decision = matrix.decideLayoutDiff(1.5, true);
      expect(decision.method).toBe('none');
      expect(decision.should_use_ai).toBe(false);
    });

    it('should use rule_based for borderline diff 2-5%', () => {
      const decision = matrix.decideLayoutDiff(3.5, true);
      expect(decision.should_use_ai).toBe(false);
    });

    it('should use rule_based when assertion has clear expectation', () => {
      const decision = matrix.decideAssertion(true, true);
      expect(decision.method).toBe('rule_based');
      expect(decision.should_use_ai).toBe(false);
    });

    it('should use none when assertion passes', () => {
      const decision = matrix.decideAssertion(false, false);
      expect(decision.method).toBe('none');
      expect(decision.should_use_ai).toBe(false);
    });
  });

  describe('AI visual trigger conditions', () => {
    beforeEach(() => {
      matrix.authorizeNetwork();
    });

    it('should use ai_visual when selector 404 and dynamic rendering without text', () => {
      const decision = matrix.decideSelectorHealing({
        selectorNotFound: true,
        domStable: false,
        hasText: false,
      });
      expect(decision.method).toBe('ai_visual');
      expect(decision.should_use_ai).toBe(true);
    });

    it('should use ai_visual when layout diff > 5% and AI available', () => {
      const decision = matrix.decideLayoutDiff(7.5, true);
      expect(decision.method).toBe('ai_visual');
      expect(decision.should_use_ai).toBe(true);
    });

    it('should use ai_visual when assertion failed without clear expectation', () => {
      const decision = matrix.decideAssertion(true, false);
      expect(decision.method).toBe('ai_visual');
      expect(decision.should_use_ai).toBe(true);
    });

    it('should not use ai_visual when network is not authorized', () => {
      matrix.denyNetwork();
      const decision = matrix.decideSelectorHealing({
        selectorNotFound: true,
        domStable: false,
        hasText: false,
      });
      expect(decision.should_use_ai).toBe(false);
      expect(decision.method).toBe('rule_based');
    });
  });

  describe('budget limits', () => {
    beforeEach(() => {
      matrix.authorizeNetwork();
    });

    it('should exhaust visual location budget after 3 calls', () => {
      matrix.decideSelectorHealing({ selectorNotFound: true, domStable: false, hasText: false });
      matrix.decideSelectorHealing({ selectorNotFound: true, domStable: false, hasText: false });
      matrix.decideSelectorHealing({ selectorNotFound: true, domStable: false, hasText: false });

      const decision = matrix.decideSelectorHealing({
        selectorNotFound: true,
        domStable: false,
        hasText: false,
      });
      expect(decision.should_use_ai).toBe(false);
      expect(decision.budget_remaining).toBe(0);
    });

    it('should exhaust assertion budget after 5 calls', () => {
      for (let i = 0; i < 5; i++) {
        matrix.decideAssertion(true, false);
      }

      const decision = matrix.decideAssertion(true, false);
      expect(decision.should_use_ai).toBe(false);
      expect(decision.budget_remaining).toBe(0);
    });

    it('should track usage stats correctly', () => {
      matrix.decideSelectorHealing({ selectorNotFound: true, domStable: false, hasText: false });
      matrix.decideSelectorHealing({ selectorNotFound: true, domStable: false, hasText: false });
      matrix.decideLayoutDiff(7.5, true);
      matrix.decideAssertion(true, false);

      const stats = matrix.getUsageStats();
      expect(stats.visual_location).toBe(2);
      expect(stats.layout_diff).toBe(1);
      expect(stats.assertion).toBe(1);
      expect(stats.total).toBe(4);
    });

    it('should reset budgets', () => {
      matrix.decideSelectorHealing({ selectorNotFound: true, domStable: false, hasText: false });
      matrix.decideAssertion(true, false);
      matrix.resetBudgets();

      const stats = matrix.getUsageStats();
      expect(stats.visual_location).toBe(0);
      expect(stats.layout_diff).toBe(0);
      expect(stats.assertion).toBe(0);
      expect(stats.total).toBe(0);
    });

    it('should allow layout diff calls without limit', () => {
      for (let i = 0; i < 100; i++) {
        matrix.decideLayoutDiff(7.5, true);
      }

      const decision = matrix.decideLayoutDiff(7.5, true);
      expect(decision.should_use_ai).toBe(true);
      expect(decision.budget_remaining).toBe(Infinity);
    });
  });

  describe('network authorization', () => {
    it('should deny AI by default', () => {
      expect(matrix.isNetworkAuthorized()).toBe(false);
    });

    it('should authorize network', () => {
      matrix.authorizeNetwork();
      expect(matrix.isNetworkAuthorized()).toBe(true);
    });

    it('should deny network', () => {
      matrix.authorizeNetwork();
      matrix.denyNetwork();
      expect(matrix.isNetworkAuthorized()).toBe(false);
    });

    it('should prevent AI usage when network is denied', () => {
      matrix.denyNetwork();
      const decision = matrix.decideLayoutDiff(10, true);
      expect(decision.should_use_ai).toBe(false);
    });
  });
});
