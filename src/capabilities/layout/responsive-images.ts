import { Page } from 'playwright';

export interface ResponsiveImageIssue {
  type: 'missing_srcset' | 'size_mismatch' | 'layout_shift';
  selector: string;
  description: string;
  current_width: number;
  natural_width: number;
}

export interface ResponsiveImageReport {
  url: string;
  issues: ResponsiveImageIssue[];
  checked_count: number;
  timestamp: string;
}

export async function checkResponsiveImages(page: Page): Promise<ResponsiveImageReport> {
  const url = page.url();

  const issues: ResponsiveImageIssue[] = await page.evaluate(() => {
    const result: Array<{
      type: 'missing_srcset' | 'size_mismatch' | 'layout_shift';
      selector: string;
      description: string;
      current_width: number;
      natural_width: number;
    }> = [];

    const images = document.querySelectorAll('img');

    for (const img of images) {
      let selector = img.id ? `#${img.id}` : '';
      if (!selector && img.className && typeof img.className === 'string') {
        const firstClass = img.className.trim().split(/\s+/)[0];
        if (firstClass) selector = `img.${firstClass}`;
      }
      if (!selector) {
        selector = `img[src="${img.getAttribute('src') || ''}"]`;
      }

      const currentWidth = img.clientWidth;
      const naturalWidth = img.naturalWidth;

      if (!img.getAttribute('srcset') && !img.getAttribute('sizes')) {
        result.push({
          type: 'missing_srcset',
          selector,
          description: `Image lacks srcset attribute for responsive delivery`,
          current_width: currentWidth,
          natural_width: naturalWidth,
        });
      }

      if (naturalWidth > 0 && currentWidth > 0) {
        const ratio = naturalWidth / currentWidth;
        if (ratio > 2) {
          result.push({
            type: 'size_mismatch',
            selector,
            description: `Natural width (${naturalWidth}px) is ${Math.round(ratio)}x larger than displayed width (${currentWidth}px), wasting bandwidth`,
            current_width: currentWidth,
            natural_width: naturalWidth,
          });
        }

        if (ratio < 0.5) {
          result.push({
            type: 'size_mismatch',
            selector,
            description: `Natural width (${naturalWidth}px) is smaller than displayed width (${currentWidth}px), causing blurry rendering`,
            current_width: currentWidth,
            natural_width: naturalWidth,
          });
        }
      }

      if (!img.getAttribute('width') && !img.getAttribute('height')) {
        const style = window.getComputedStyle(img);
        if (style.display !== 'none') {
          result.push({
            type: 'layout_shift',
            selector,
            description: `Image missing explicit width/height attributes, may cause cumulative layout shift`,
            current_width: currentWidth,
            natural_width: naturalWidth,
          });
        }
      }
    }

    return result;
  });

  const checkedCount = await page.evaluate(() => document.querySelectorAll('img').length);

  return {
    url,
    issues,
    checked_count: checkedCount,
    timestamp: new Date().toISOString(),
  };
}
