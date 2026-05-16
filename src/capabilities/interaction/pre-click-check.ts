import type { Page } from 'playwright';
import type {
  HitTarget,
  TimingValidity,
  Accessibility,
  PreClickValidation,
} from '../../types';
import { ErrorCode, ErrorCategory } from '../../types';

export class PreClickCheck {
  async check(selector: string, page: Page): Promise<PreClickValidation> {
    const hitTarget = await this.checkHitTarget(selector, page);
    const timingValidity = await this.checkTimingValidity(selector, page);
    const accessibility = await this.checkAccessibility(selector, page);

    return {
      hit_target: hitTarget,
      timing_validity: timingValidity,
      accessibility: accessibility,
    };
  }

  private async checkHitTarget(selector: string, page: Page): Promise<HitTarget> {
    const result = await page.evaluate((sel) => {
      const element = document.querySelector(sel);
      if (!element) {
        return { status: false, actual_element: undefined, offset_pixels: undefined } as HitTarget;
      }

      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const elementAtPoint = document.elementFromPoint(centerX, centerY);
      if (!elementAtPoint) {
        return { status: false, actual_element: undefined, offset_pixels: undefined } as HitTarget;
      }

      const isMatch = element === elementAtPoint || element.contains(elementAtPoint);

      let actualElement: string | undefined;
      let offsetPixels: number | undefined;

      if (!isMatch) {
        actualElement = elementAtPoint.tagName.toLowerCase();
        if (elementAtPoint.id) {
          actualElement = `#${elementAtPoint.id}`;
        } else if (elementAtPoint.className && typeof elementAtPoint.className === 'string') {
          const firstClass = elementAtPoint.className.trim().split(/\s+/)[0];
          if (firstClass) actualElement = `${elementAtPoint.tagName.toLowerCase()}.${firstClass}`;
        }

        const actualRect = elementAtPoint.getBoundingClientRect();
        const offset = Math.sqrt(
          Math.pow(centerX - (actualRect.left + actualRect.width / 2), 2) +
          Math.pow(centerY - (actualRect.top + actualRect.height / 2), 2)
        );
        offsetPixels = Math.round(offset);
      }

      return { status: isMatch, actual_element: actualElement, offset_pixels: offsetPixels } as HitTarget;
    }, selector);

    if (!result.status && result.actual_element) {
      const err: any = new Error(`Element is occluded by ${result.actual_element}`);
      err.code = ErrorCode.ELEMENT_OCCLUDED;
      err.category = ErrorCategory.NON_BLOCKING;
      throw err;
    }

    return result;
  }

  private async checkTimingValidity(selector: string, page: Page): Promise<TimingValidity> {
    const result = await page.evaluate((sel) => {
      const element = document.querySelector(sel);
      if (!element) {
        return { status: false, disabled: true, in_transition: false, pending_requests: false } as TimingValidity;
      }

      const htmlEl = element as HTMLElement;
      const disabled = htmlEl.hasAttribute('disabled') || htmlEl.getAttribute('aria-disabled') === 'true';

      const style = window.getComputedStyle(htmlEl);
      const inTransition =
        style.transitionDuration !== '0s' ||
        style.transitionProperty !== 'all' ||
        style.animationName !== 'none';

      return { status: !disabled && !inTransition, disabled, in_transition: inTransition, pending_requests: false } as TimingValidity;
    }, selector);

    if (result.disabled) {
      const err: any = new Error(`Element is disabled`);
      err.code = ErrorCode.ELEMENT_DISABLED;
      err.category = ErrorCategory.NON_BLOCKING;
      throw err;
    }

    return result;
  }

  private async checkAccessibility(selector: string, page: Page): Promise<Accessibility> {
    return page.evaluate((sel) => {
      const element = document.querySelector(sel);
      if (!element) {
        return { status: false, role: undefined, tabindex: undefined, aria_label: undefined, min_touch_size_met: false } as Accessibility;
      }

      const htmlEl = element as HTMLElement;
      const role = htmlEl.getAttribute('role') || undefined;
      const tabindexAttr = htmlEl.getAttribute('tabindex');
      const tabindex = tabindexAttr !== null ? parseInt(tabindexAttr, 10) : undefined;
      const ariaLabel = htmlEl.getAttribute('aria-label') || undefined;

      const rect = htmlEl.getBoundingClientRect();
      const minTouchSizeMet = rect.width >= 44 && rect.height >= 44;

      const hasAccessibleProps = !!role || tabindex !== undefined || !!ariaLabel;

      return {
        status: hasAccessibleProps && minTouchSizeMet,
        role,
        tabindex,
        aria_label: ariaLabel,
        min_touch_size_met: minTouchSizeMet,
      } as Accessibility;
    }, selector);
  }
}
