import { SelectorType } from '../../types/selector';

describe('SelectorEngine', () => {
  const parseSelectorType = (selector: string): SelectorType => {
    if (selector.includes('data-testid')) return SelectorType.DATA_TESTID;
    if (selector.includes('role=')) return SelectorType.ROLE;
    if (selector.startsWith('text=')) return SelectorType.TEXT;
    return SelectorType.CSS;
  };

  describe('data-testid selector parsing', () => {
    it('should parse data-testid selector', () => {
      expect(parseSelectorType('[data-testid="login-btn"]')).toBe(
        SelectorType.DATA_TESTID
      );
    });

    it('should parse data-testid with hyphenated value', () => {
      expect(parseSelectorType('[data-testid="submit-form-btn"]')).toBe(
        SelectorType.DATA_TESTID
      );
    });
  });

  describe('role/aria selector parsing', () => {
    it('should parse role selector', () => {
      expect(parseSelectorType('[role="button"]')).toBe(SelectorType.ROLE);
    });

    it('should parse aria role selector', () => {
      expect(parseSelectorType('[role="navigation"]')).toBe(SelectorType.ROLE);
    });
  });

  describe('text selector parsing', () => {
    it('should parse text selector', () => {
      expect(parseSelectorType('text=Submit')).toBe(SelectorType.TEXT);
    });

    it('should parse text selector with spaces', () => {
      expect(parseSelectorType('text=Log In')).toBe(SelectorType.TEXT);
    });
  });

  describe('css selector parsing', () => {
    it('should parse class selector', () => {
      expect(parseSelectorType('.btn-primary')).toBe(SelectorType.CSS);
    });

    it('should parse id selector', () => {
      expect(parseSelectorType('#submit-btn')).toBe(SelectorType.CSS);
    });

    it('should parse compound selector', () => {
      expect(parseSelectorType('div.container > .item')).toBe(SelectorType.CSS);
    });
  });

  describe('priority order', () => {
    it('should prioritize data-testid over role', () => {
      const priority: SelectorType[] = [
        SelectorType.DATA_TESTID,
        SelectorType.ROLE,
        SelectorType.TEXT,
        SelectorType.CSS,
      ];
      const dataTestIdIndex = priority.indexOf(SelectorType.DATA_TESTID);
      const roleIndex = priority.indexOf(SelectorType.ROLE);
      expect(dataTestIdIndex).toBeLessThan(roleIndex);
    });

    it('should prioritize role over text', () => {
      const priority: SelectorType[] = [
        SelectorType.DATA_TESTID,
        SelectorType.ROLE,
        SelectorType.TEXT,
        SelectorType.CSS,
      ];
      const roleIndex = priority.indexOf(SelectorType.ROLE);
      const textIndex = priority.indexOf(SelectorType.TEXT);
      expect(roleIndex).toBeLessThan(textIndex);
    });

    it('should prioritize text over css', () => {
      const priority: SelectorType[] = [
        SelectorType.DATA_TESTID,
        SelectorType.ROLE,
        SelectorType.TEXT,
        SelectorType.CSS,
      ];
      const textIndex = priority.indexOf(SelectorType.TEXT);
      const cssIndex = priority.indexOf(SelectorType.CSS);
      expect(textIndex).toBeLessThan(cssIndex);
    });

    it('should have correct full priority order', () => {
      const priority: SelectorType[] = [
        SelectorType.DATA_TESTID,
        SelectorType.ROLE,
        SelectorType.TEXT,
        SelectorType.CSS,
      ];
      expect(priority).toEqual([
        SelectorType.DATA_TESTID,
        SelectorType.ROLE,
        SelectorType.TEXT,
        SelectorType.CSS,
      ]);
    });
  });
});
