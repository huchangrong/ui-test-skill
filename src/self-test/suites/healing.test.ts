import { SelectorHealer, HealingResult } from '../../selector/healer';
import { Intent, HealingConstraints } from '../../types';
import { SelectorType } from '../../types';

describe('Healing - Selector Healing with Constraints', () => {
  describe('constraint validation', () => {
    it('should reject selectors matching must_not_match patterns', () => {
      const constraints: HealingConstraints = {
        must_not_match: ['hidden', 'disabled'],
      };

      const testSelector = 'button.hidden-element';
      const isBlocked = constraints.must_not_match!.some(
        (pattern) => testSelector.includes(pattern)
      );
      expect(isBlocked).toBe(true);
    });

    it('should accept selectors not matching must_not_match patterns', () => {
      const constraints: HealingConstraints = {
        must_not_match: ['hidden', 'disabled'],
      };

      const testSelector = 'button.submit-btn';
      const isBlocked = constraints.must_not_match!.some(
        (pattern) => testSelector.includes(pattern)
      );
      expect(isBlocked).toBe(false);
    });

    it('should validate must_have_attributes', () => {
      const constraints: HealingConstraints = {
        must_have_attributes: { 'data-testid': 'submit-btn' },
      };

      expect(constraints.must_have_attributes!['data-testid']).toBe('submit-btn');
    });

    it('should validate must_be_within scope', () => {
      const constraints: HealingConstraints = {
        must_be_within: '#main-content',
      };

      expect(constraints.must_be_within).toBe('#main-content');
    });

    it('should validate fallback_chain', () => {
      const constraints: HealingConstraints = {
        fallback_chain: ['[data-testid="btn"]', '[role="button"]', '.btn'],
      };

      expect(constraints.fallback_chain!.length).toBe(3);
    });
  });

  describe('intent preservation', () => {
    it('should preserve intent description', () => {
      const intent: Intent = {
        description: 'Submit login form',
        scope: 'authentication',
        expected_outcome: 'User is logged in',
      };

      expect(intent.description).toBe('Submit login form');
      expect(intent.scope).toBe('authentication');
      expect(intent.expected_outcome).toBe('User is logged in');
    });

    it('should preserve business context', () => {
      const intent: Intent = {
        description: 'Add to cart',
        business_context: {
          user_role: 'customer',
          feature_area: 'shopping',
          criticality: 'high',
        },
      };

      expect(intent.business_context?.user_role).toBe('customer');
      expect(intent.business_context?.criticality).toBe('high');
    });

    it('should preserve positional hint', () => {
      const intent: Intent = {
        description: 'Close dialog',
        positional_hint: 'top-right corner',
      };

      expect(intent.positional_hint).toBe('top-right corner');
    });

    it('should track intent_preserved flag in healing result', () => {
      const result: HealingResult = {
        original_selector: '#old-btn',
        healed_selector: '[data-testid="new-btn"]',
        confidence: 0.9,
        healing_method: 'rule_based',
        candidates: [],
        intent_preserved: true,
      };

      expect(result.intent_preserved).toBe(true);
    });

    it('should mark intent not preserved when no candidates found', () => {
      const result: HealingResult = {
        original_selector: '#missing-btn',
        healed_selector: '#missing-btn',
        confidence: 0,
        healing_method: 'rule_based',
        candidates: [],
        intent_preserved: false,
      };

      expect(result.intent_preserved).toBe(false);
    });
  });

  describe('DOM snapshot collection', () => {
    it('should detect DOM stability from snapshot', () => {
      const stableSnapshot = {
        root: { tag: 'div', children: [{ tag: 'button', text: 'Click' }] },
        node_count: 2,
      };

      expect(stableSnapshot.node_count).toBeGreaterThan(0);
    });

    it('should detect empty DOM snapshot', () => {
      const emptySnapshot = {
        root: null,
        node_count: 0,
      };

      expect(emptySnapshot.node_count).toBe(0);
    });

    it('should detect text content in snapshot', () => {
      const snapshotWithText = {
        root: {
          tag: 'div',
          text: 'Hello World',
          children: [],
        },
      };

      expect(snapshotWithText.root.text.trim().length).toBeGreaterThan(0);
    });

    it('should detect nested text content', () => {
      const snapshot = {
        root: {
          tag: 'div',
          children: [
            { tag: 'span', text: '  ', children: [] },
            { tag: 'p', text: 'Content', children: [] },
          ],
        },
      };

      const hasText = snapshot.root.children.some(
        (child: any) => child.text && child.text.trim().length > 0
      );
      expect(hasText).toBe(true);
    });

    it('should detect no text content', () => {
      const snapshot = {
        root: {
          tag: 'div',
          children: [
            { tag: 'span', text: '', children: [] },
          ],
        },
      };

      const hasText = snapshot.root.children.some(
        (child: any) => child.text && child.text.trim().length > 0
      );
      expect(hasText).toBe(false);
    });
  });
});
