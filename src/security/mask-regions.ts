import { Page } from 'playwright';

export interface MaskRegion {
  selector: string;
  maskColor?: string;
  label?: string;
}

export interface MaskConfig {
  regions: MaskRegion[];
  defaultColor: string;
}

export async function applyMaskRegions(page: Page, config: MaskConfig): Promise<void> {
  for (const region of config.regions) {
    const color = region.maskColor ?? config.defaultColor;
    const label = region.label ?? 'MASKED';
    await page.evaluate(
      ({ selector, maskColor, maskLabel }) => {
        const elements = document.querySelectorAll(selector);
        for (let i = 0; i < elements.length; i++) {
          const el = elements[i];
          const overlay = document.createElement('div');
          overlay.setAttribute('data-mask-region', 'true');
          overlay.setAttribute('data-mask-label', maskLabel);
          overlay.style.position = 'absolute';
          overlay.style.top = '0';
          overlay.style.left = '0';
          overlay.style.width = '100%';
          overlay.style.height = '100%';
          overlay.style.backgroundColor = maskColor;
          overlay.style.zIndex = '99999';
          overlay.style.pointerEvents = 'none';
          overlay.style.display = 'flex';
          overlay.style.alignItems = 'center';
          overlay.style.justifyContent = 'center';
          overlay.style.color = '#fff';
          overlay.style.fontSize = '14px';
          overlay.style.fontWeight = 'bold';
          overlay.textContent = maskLabel;
          const parent = el as HTMLElement;
          if (parent.style.position === 'static' || !parent.style.position) {
            parent.style.position = 'relative';
          }
          parent.appendChild(overlay);
        }
      },
      { selector: region.selector, maskColor: color, maskLabel: label }
    );
  }
}

export function sanitizeReport(report: any, sensitiveKeys: string[]): any {
  if (report === null || report === undefined) {
    return report;
  }
  if (typeof report === 'string') {
    return report;
  }
  if (Array.isArray(report)) {
    return report.map((item) => sanitizeReport(item, sensitiveKeys));
  }
  if (typeof report === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(report)) {
      if (sensitiveKeys.some((sk) => key.toLowerCase().includes(sk.toLowerCase()))) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeReport(value, sensitiveKeys);
      }
    }
    return sanitized;
  }
  return report;
}

export const DEFAULT_SENSITIVE_KEYS: string[] = [
  'password',
  'token',
  'secret',
  'credential',
  'api_key',
  'auth',
  'cookie',
  'session',
];
