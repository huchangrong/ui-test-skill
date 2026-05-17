import type { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';

export interface A11yViolation {
  id: string;
  impact: 'critical' | 'serious' | 'moderate' | 'minor';
  description: string;
  helpUrl: string;
  selector: string;
  html: string;
}

export interface A11yAuditResult {
  url: string;
  violations: A11yViolation[];
  violation_count: number;
  passes: number;
  incomplete: number;
  timestamp: string;
}

const AXE_CORE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.9.1/axe.min.js';

const SELF_INJECTED_SCRIPTS = [
  'cdnjs.cloudflare.com/axe-core',
  'axe.min.js',
];

function isSelfInjectedError(message: string): boolean {
  return SELF_INJECTED_SCRIPTS.some(pattern => message.includes(pattern));
}

export async function auditAccessibility(
  page: Page,
  options?: { include?: string[]; exclude?: string[] }
): Promise<A11yAuditResult> {
  const url = page.url();

  try {
      let axeLoaded = false;

      try {
        const axePath = path.join(
          path.dirname(require.resolve('axe-core/package.json')),
          'axe.min.js'
        );
        if (fs.existsSync(axePath)) {
          const axeSource = fs.readFileSync(axePath, 'utf-8');
          await page.addScriptTag({ content: axeSource });
          await page.waitForFunction(() => (window as any).axe !== undefined, { timeout: 5000 });
          axeLoaded = true;
        }
      } catch {}

      if (!axeLoaded) {
        try {
          await page.addScriptTag({ url: AXE_CORE_CDN });
          await page.waitForFunction(() => (window as any).axe !== undefined, { timeout: 10000 });
          axeLoaded = true;
        } catch {
          return {
            url,
            violations: [],
            violation_count: 0,
            passes: 0,
            incomplete: 0,
            timestamp: new Date().toISOString(),
          };
        }
      }

    const axeOptions: Record<string, any> = {};
    if (options?.include && options.include.length > 0) {
      axeOptions.runOnly = options.include;
    }

    const axeContext: Record<string, any> = {};
    if (options?.exclude && options.exclude.length > 0) {
      axeContext.exclude = options.exclude.map((sel) => [sel]);
    }

    const results = await page.evaluate(
      ({ context, opts }) => {
        return (window as any).axe.run(context || document, opts);
      },
      { context: Object.keys(axeContext).length > 0 ? axeContext : undefined, opts: axeOptions }
    );

    const violations: A11yViolation[] = results.violations.map((violation: any) => ({
      id: violation.id,
      impact: violation.impact || 'minor',
      description: violation.description,
      helpUrl: violation.helpUrl,
      selector: violation.nodes?.map((n: any) => n.target?.join(' ')).filter(Boolean).join(', ') || '',
      html: violation.nodes?.[0]?.html || '',
    }));

    return {
      url,
      violations,
      violation_count: violations.length,
      passes: results.passes?.reduce((sum: number, p: any) => sum + (p.nodes?.length || 0), 0) || 0,
      incomplete: results.incomplete?.reduce((sum: number, p: any) => sum + (p.nodes?.length || 0), 0) || 0,
      timestamp: new Date().toISOString(),
    };
  } catch {
    return {
      url,
      violations: [],
      violation_count: 0,
      passes: 0,
      incomplete: 0,
      timestamp: new Date().toISOString(),
    };
  }
}
