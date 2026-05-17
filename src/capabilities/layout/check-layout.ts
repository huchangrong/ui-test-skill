import { Page } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';

export interface LayoutViolation {
  type: 'overlap' | 'overflow' | 'occlusion';
  severity: 'critical' | 'high' | 'medium' | 'low';
  selector: string;
  description: string;
  evidence: string;
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface LayoutCheckResult {
  viewport: {
    name: string;
    width: number;
    height: number;
  };
  screenshot_path: string;
  violations: LayoutViolation[];
  timestamp: string;
}

export async function checkLayout(
  page: Page,
  viewports: Array<{ name: string; width: number; height: number }>,
  screenshotDir: string
): Promise<LayoutCheckResult[]> {
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const results: LayoutCheckResult[] = [];

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.waitForTimeout(500);

    const screenshotFilename = `layout-${viewport.name}-${viewport.width}x${viewport.height}.png`;
    const screenshotPath = path.join(screenshotDir, screenshotFilename);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const violations: LayoutViolation[] = await page.evaluate(() => {
      const detected: Array<{
        type: 'overlap' | 'overflow' | 'occlusion';
        severity: 'critical' | 'high' | 'medium' | 'low';
        selector: string;
        description: string;
        evidence: string;
        rect: { x: number; y: number; width: number; height: number };
      }> = [];

      const elements = document.querySelectorAll('*');
      const MAX_ELEMENTS = 300;
      const visibleElements: Array<{
        el: Element;
        rect: DOMRect;
        selector: string;
      }> = [];

      const elementList = elements.length > MAX_ELEMENTS
        ? Array.from(elements).slice(0, MAX_ELEMENTS)
        : Array.from(elements);

      function isInteractiveElement(el: Element): boolean {
        const tagName = el.tagName.toLowerCase();
        const interactiveTags = ['button', 'a', 'input', 'select', 'textarea'];
        for (let i = 0; i < interactiveTags.length; i++) {
          if (interactiveTags[i] === tagName) return true;
        }
        if (el.getAttribute('role') === 'button') return true;
        if (el.getAttribute('onclick')) return true;
        const style = window.getComputedStyle(el);
        if (style.cursor === 'pointer') return true;
        return false;
      }

      function isSmallUIElement(rect: DOMRect): boolean {
        return rect.width < 60 && rect.height < 60;
      }

      function isHeaderOrToolbar(el: Element): boolean {
        const selector = el.id || (el.className && typeof el.className === 'string' ? el.className : '');
        const selectorLower = selector.toLowerCase();
        const patterns = ['header', 'toolbar', 'nav', 'menu', 'burger', 'cart', 'icon', 'btn', 'button'];
        for (let i = 0; i < patterns.length; i++) {
          if (selectorLower.indexOf(patterns[i]) !== -1) return true;
        }
        return false;
      }

      function shouldSkipOcclusion(occluded: Element, occluder: Element, occludedRect: DOMRect, occluderRect: DOMRect): boolean {
        if (isInteractiveElement(occluder) && isSmallUIElement(occluderRect)) return true;
        if (isInteractiveElement(occluded) && isSmallUIElement(occludedRect)) return true;
        if (isHeaderOrToolbar(occluder) && isSmallUIElement(occluderRect)) return true;
        if (isHeaderOrToolbar(occluded) && isHeaderOrToolbar(occluder)) return true;
        if (occluderRect.width < 50 && occluderRect.height < 50) return true;
        return false;
      }

      for (const el of elementList) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;

        let selector = el.tagName.toLowerCase();
        if (el.id) {
          selector = `#${el.id}`;
        } else if (el.className && typeof el.className === 'string') {
          const firstClass = el.className.trim().split(/\s+/)[0];
          if (firstClass) selector = `${el.tagName.toLowerCase()}.${firstClass}`;
        }

        visibleElements.push({ el, rect, selector });
      }

      for (let i = 0; i < visibleElements.length; i++) {
        const a = visibleElements[i];

        const overflowStyle = window.getComputedStyle(a.el).overflow;
        if (overflowStyle === 'hidden' || overflowStyle === 'auto' || overflowStyle === 'scroll') {
          if (a.el.scrollWidth > a.el.clientWidth + 1 || a.el.scrollHeight > a.el.clientHeight + 1) {
            detected.push({
              type: 'overflow',
              severity: 'medium',
              selector: a.selector,
              description: `Element overflows its container (scrollWidth=${a.el.scrollWidth}, clientWidth=${a.el.clientWidth})`,
              evidence: `scrollWidth=${a.el.scrollWidth}, clientWidth=${a.el.clientWidth}, scrollHeight=${a.el.scrollHeight}, clientHeight=${a.el.clientHeight}`,
              rect: {
                x: Math.round(a.rect.x),
                y: Math.round(a.rect.y),
                width: Math.round(a.rect.width),
                height: Math.round(a.rect.height),
              },
            });
          }
        }

        for (let j = i + 1; j < visibleElements.length; j++) {
          const b = visibleElements[j];

          const overlapX = Math.max(0, Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left));
          const overlapY = Math.max(0, Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top));
          const overlapArea = overlapX * overlapY;

          if (overlapArea > 0) {
            const aArea = a.rect.width * a.rect.height;
            const bArea = b.rect.width * b.rect.height;
            const smallerArea = Math.min(aArea, bArea);
            const overlapRatio = overlapArea / smallerArea;

            if (overlapRatio > 0.8) {
              const isParentChild = a.el.contains(b.el) || b.el.contains(a.el);
              if (!isParentChild) {
                const aZIndex = parseInt(window.getComputedStyle(a.el).zIndex || '0', 10);
                const bZIndex = parseInt(window.getComputedStyle(b.el).zIndex || '0', 10);

                if (aZIndex !== bZIndex) {
                  const occluded = aZIndex < bZIndex ? a : b;
                  const occluder = aZIndex < bZIndex ? b : a;
                  
                  if (shouldSkipOcclusion(occluded.el, occluder.el, occluded.rect, occluder.rect)) {
                    continue;
                  }
                  
                  detected.push({
                    type: 'occlusion',
                    severity: overlapRatio > 0.95 ? 'high' : 'medium',
                    selector: occluded.selector,
                    description: `Element is occluded by ${occluder.selector} (overlap ${Math.round(overlapRatio * 100)}%)`,
                    evidence: `z-index: ${aZIndex} vs ${bZIndex}, overlap area: ${Math.round(overlapArea)}px²`,
                    rect: {
                      x: Math.round(occluded.rect.x),
                      y: Math.round(occluded.rect.y),
                      width: Math.round(occluded.rect.width),
                      height: Math.round(occluded.rect.height),
                    },
                  });
                }
              }
            }
          }
        }
      }

      return detected;
    });

    results.push({
      viewport: { name: viewport.name, width: viewport.width, height: viewport.height },
      screenshot_path: screenshotPath,
      violations,
      timestamp: new Date().toISOString(),
    });
  }

  return results;
}
