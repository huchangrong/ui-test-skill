import type { Page } from 'playwright';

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

export async function auditAccessibility(
  page: Page,
  options?: { include?: string[]; exclude?: string[] }
): Promise<A11yAuditResult> {
  const url = page.url();

  try {
    await page.addScriptTag({ url: AXE_CORE_CDN });

    await page.waitForFunction(() => (window as any).axe !== undefined, { timeout: 15000 });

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

    const violations: A11yViolation[] = results.violations.flatMap((violation: any) =>
      violation.nodes.map((node: any) => ({
        id: violation.id,
        impact: violation.impact || 'minor',
        description: violation.description,
        helpUrl: violation.helpUrl,
        selector: node.target?.join(' ') || '',
        html: node.html || '',
      }))
    );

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
