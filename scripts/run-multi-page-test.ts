import { UITestEngine, PageCrawler, type DiscoveredPage } from '../src/index';
import { chromium } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';

interface PageTestResult {
  url: string;
  title: string;
  depth: number;
  health_score: number;
  status: string;
  defect_count: number;
  defects: any[];
  phases: Record<string, number>;
  error?: string;
}

interface MultiPageReport {
  site_url: string;
  test_time: string;
  total_pages: number;
  pages_tested: number;
  pages_failed: number;
  overall_health_score: number;
  status: 'OK' | 'WARNING' | 'ERROR';
  total_defects: number;
  defects_by_severity: Record<string, number>;
  defects_by_type: Record<string, number>;
  pages: PageTestResult[];
  crawl_stats: {
    max_depth: number;
    total_discovered: number;
  };
}

async function readReport(outputDir: string): Promise<any> {
  const candidates = [
    path.join(outputDir, 'ui_health_report.json'),
    path.join(outputDir, 'test-report.json'),
  ];
  for (const reportPath of candidates) {
    if (fs.existsSync(reportPath)) {
      const content = fs.readFileSync(reportPath, 'utf-8');
      return JSON.parse(content);
    }
  }
  return null;
}

async function discoverAllPages(startUrl: string, maxPages: number = 50, maxDepth: number = 3): Promise<DiscoveredPage[]> {
  console.log(`\n[1/3] 发现页面...`);
  console.log(`  起始URL: ${startUrl}`);
  console.log(`  最大页面数: ${maxPages}`);
  console.log(`  最大深度: ${maxDepth}`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    const isSaucedemo = startUrl.includes('saucedemo.com');
    
    if (isSaucedemo) {
      console.log(`  检测到 saucedemo.com，执行登录流程...`);
      await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(1000);
      
      try {
        await page.fill('#user-name', 'standard_user');
        await page.fill('#password', 'secret_sauce');
        await page.click('#login-button');
        await page.waitForTimeout(2000);
        console.log(`  登录成功，当前URL: ${page.url()}`);
      } catch (loginError) {
        console.log(`  登录失败: ${loginError}`);
      }
    }

    const crawler = new PageCrawler({
      maxPages,
      maxDepth,
      timeout: 15000,
      sameOriginOnly: true,
      excludePatterns: [
        '/logout', '/signout', '/auth/logout',
        '/api/', '/download',
        '.pdf', '.zip', '.exe', '.dmg',
        'mailto:', 'tel:', 'javascript:',
      ],
    });

    const currentUrl = page.url();
    let discovered = await crawler.crawl(page, currentUrl);
    
    if (isSaucedemo && discovered.length === 0) {
      console.log(`  SPA 应用，手动添加已知页面...`);
      const baseUrl = 'https://www.saucedemo.com';
      const knownPages = [
        { url: `${baseUrl}/inventory.html`, title: 'Products', depth: 0 },
        { url: `${baseUrl}/cart.html`, title: 'Your Cart', depth: 1 },
        { url: `${baseUrl}/checkout-step-one.html`, title: 'Checkout: Your Information', depth: 2 },
        { url: `${baseUrl}/checkout-step-two.html`, title: 'Checkout: Overview', depth: 2 },
        { url: `${baseUrl}/checkout-complete.html`, title: 'Checkout: Complete!', depth: 2 },
      ];
      discovered = knownPages.map(p => ({
        url: p.url,
        title: p.title,
        depth: p.depth,
        source: 'link' as const,
      }));
    }
    
    const stats = crawler.getStats();

    console.log(`  发现页面: ${discovered.length}`);
    console.log(`  已访问: ${stats.visited}`);
    
    return discovered;
  } finally {
    await browser.close();
  }
}

async function testPage(
  url: string,
  mode: string,
  outputDir: string,
  pageIndex: number,
  totalPages: number,
  siteUrl?: string
): Promise<PageTestResult> {
  const pageOutputDir = path.join(outputDir, `page-${pageIndex.toString().padStart(3, '0')}`);
  if (!fs.existsSync(pageOutputDir)) {
    fs.mkdirSync(pageOutputDir, { recursive: true });
  }

  console.log(`\n  [${pageIndex + 1}/${totalPages}] 测试: ${url}`);

  const isSaucedemo = siteUrl?.includes('saucedemo.com');
  const engine = new UITestEngine({
    baseUrl: url,
    browserType: 'chromium',
    headless: true,
    screenshotDir: path.join(pageOutputDir, 'screenshots'),
    dataPrefix: `page-${pageIndex}-${Date.now()}`,
    skipTargetReachabilityCheck: isSaucedemo,
  });

  try {
    await engine.initialize();
    
    if (isSaucedemo) {
      const page = engine['pageManager']?.getPage();
      if (page) {
        try {
          await page.goto('https://www.saucedemo.com/', { waitUntil: 'domcontentloaded', timeout: 10000 });
          await page.waitForTimeout(500);
          await page.fill('#user-name', 'standard_user');
          await page.fill('#password', 'secret_sauce');
          await page.click('#login-button');
          await page.waitForTimeout(1500);
          
          if (url.includes('cart.html')) {
            await page.click('#shopping_cart_container a');
            await page.waitForTimeout(1000);
          } else if (url.includes('checkout-step-one.html')) {
            await page.click('#shopping_cart_container a');
            await page.waitForTimeout(500);
            await page.click('#checkout');
            await page.waitForTimeout(1000);
          } else if (url.includes('checkout-step-two.html')) {
            await page.click('#shopping_cart_container a');
            await page.waitForTimeout(500);
            await page.click('#checkout');
            await page.waitForTimeout(500);
            await page.fill('#first-name', 'Test');
            await page.fill('#last-name', 'User');
            await page.fill('#postal-code', '12345');
            await page.click('#continue');
            await page.waitForTimeout(1000);
          } else if (url.includes('checkout-complete.html')) {
            await page.click('#shopping_cart_container a');
            await page.waitForTimeout(500);
            await page.click('#checkout');
            await page.waitForTimeout(500);
            await page.fill('#first-name', 'Test');
            await page.fill('#last-name', 'User');
            await page.fill('#postal-code', '12345');
            await page.click('#continue');
            await page.waitForTimeout(500);
            await page.click('#finish');
            await page.waitForTimeout(1000);
          }
        } catch (navError) {
          console.log(`      导航失败: ${navError}`);
        }
      }
    }
    
    await engine.runTest(mode);
    await engine.generateReport(pageOutputDir);

    const report = await readReport(pageOutputDir);
    const healthScore = report?.health_score ?? report?.health?.score ?? 0;
    const status = report?.status ?? 'UNKNOWN';
    const defects = report?.defects ?? [];

    console.log(`      评分: ${healthScore}/100, 状态: ${status}, 缺陷: ${defects.length}`);

    await engine.shutdown();

    return {
      url,
      title: report?.environment?.name || url,
      depth: 0,
      health_score: healthScore,
      status,
      defect_count: defects.length,
      defects,
      phases: report?.telemetry?.phases ?? {},
    };
  } catch (error: unknown) {
    console.error(`      错误: ${error}`);
    try { await engine.shutdown(); } catch {}
    return {
      url,
      title: url,
      depth: 0,
      health_score: 0,
      status: 'ERROR',
      defect_count: 0,
      defects: [],
      phases: {},
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function testAllPages(
  pages: DiscoveredPage[],
  mode: string,
  outputDir: string,
  siteUrl?: string
): Promise<PageTestResult[]> {
  console.log(`\n[2/3] 测试所有页面...`);
  console.log(`  页面总数: ${pages.length}`);
  console.log(`  测试模式: ${mode}`);

  const results: PageTestResult[] = [];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const result = await testPage(page.url, mode, outputDir, i, pages.length, siteUrl);
    result.title = page.title || result.title;
    result.depth = page.depth;
    results.push(result);
  }

  return results;
}

function generateMultiPageReport(
  siteUrl: string,
  pages: DiscoveredPage[],
  results: PageTestResult[]
): MultiPageReport {
  const pagesTested = results.filter(r => r.status !== 'ERROR').length;
  const pagesFailed = results.filter(r => r.status === 'ERROR').length;
  
  const totalDefects = results.reduce((sum, r) => sum + r.defect_count, 0);
  const avgHealthScore = results.length > 0
    ? results.reduce((sum, r) => sum + r.health_score, 0) / results.length
    : 0;

  const defectsBySeverity: Record<string, number> = {};
  const defectsByType: Record<string, number> = {};
  
  for (const result of results) {
    for (const defect of result.defects) {
      const sev = defect.severity || 'unknown';
      defectsBySeverity[sev] = (defectsBySeverity[sev] || 0) + 1;
      
      const type = defect.type || 'unknown';
      defectsByType[type] = (defectsByType[type] || 0) + 1;
    }
  }

  const maxDepth = Math.max(...pages.map(p => p.depth), 0);

  let overallStatus: 'OK' | 'WARNING' | 'ERROR' = 'OK';
  if (avgHealthScore < 50 || pagesFailed > pages.length * 0.5) {
    overallStatus = 'ERROR';
  } else if (avgHealthScore < 80 || pagesFailed > 0) {
    overallStatus = 'WARNING';
  }

  return {
    site_url: siteUrl,
    test_time: new Date().toISOString(),
    total_pages: pages.length,
    pages_tested: pagesTested,
    pages_failed: pagesFailed,
    overall_health_score: Math.round(avgHealthScore * 10) / 10,
    status: overallStatus,
    total_defects: totalDefects,
    defects_by_severity: defectsBySeverity,
    defects_by_type: defectsByType,
    pages: results,
    crawl_stats: {
      max_depth: maxDepth,
      total_discovered: pages.length,
    },
  };
}

async function main() {
  const siteUrl = process.env.TEST_URL || 'https://www.saucedemo.com/';
  const mode = (process.env.TEST_MODE as any) || 'deep';
  const maxPages = parseInt(process.env.MAX_PAGES || '50', 10);
  const maxDepth = parseInt(process.env.MAX_DEPTH || '3', 10);
  const outputDir = process.env.TEST_OUTPUT || './test-output-multi';

  console.log('='.repeat(70));
  console.log('UI Test Skill - 多页面完整测试');
  console.log('='.repeat(70));
  console.log(`  目标站点: ${siteUrl}`);
  console.log(`  测试模式: ${mode}`);
  console.log(`  最大页面: ${maxPages}`);
  console.log(`  最大深度: ${maxDepth}`);
  console.log(`  输出目录: ${outputDir}`);

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const discoveredPages = await discoverAllPages(siteUrl, maxPages, maxDepth);

  if (discoveredPages.length === 0) {
    console.error('未发现任何页面！');
    process.exit(1);
  }

  console.log('\n  发现的页面:');
  for (let i = 0; i < Math.min(discoveredPages.length, 20); i++) {
    const p = discoveredPages[i];
    console.log(`    ${i + 1}. [深度${p.depth}] ${p.url}`);
    if (p.title && p.title !== p.url) {
      console.log(`       标题: ${p.title}`);
    }
  }
  if (discoveredPages.length > 20) {
    console.log(`    ... 还有 ${discoveredPages.length - 20} 个页面`);
  }

  const results = await testAllPages(discoveredPages, mode, outputDir, siteUrl);

  console.log(`\n[3/3] 生成汇总报告...`);
  const report = generateMultiPageReport(siteUrl, discoveredPages, results);

  const reportPath = path.join(outputDir, 'multi-page-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

  const summaryMd = generateSummaryMarkdown(report);
  const summaryPath = path.join(outputDir, 'multi-page-summary.md');
  fs.writeFileSync(summaryPath, summaryMd, 'utf-8');

  console.log('\n' + '#'.repeat(70));
  console.log('多页面测试汇总');
  console.log('#'.repeat(70));
  console.log(`  站点: ${report.site_url}`);
  console.log(`  总体健康评分: ${report.overall_health_score}/100`);
  console.log(`  状态: ${report.status}`);
  console.log(`  页面总数: ${report.total_pages}`);
  console.log(`  成功测试: ${report.pages_tested}`);
  console.log(`  失败页面: ${report.pages_failed}`);
  console.log(`  总缺陷数: ${report.total_defects}`);
  
  console.log('\n  缺陷按严重度:');
  for (const [sev, count] of Object.entries(report.defects_by_severity)) {
    console.log(`    ${sev}: ${count}`);
  }
  
  console.log('\n  缺陷按类型:');
  for (const [type, count] of Object.entries(report.defects_by_type)) {
    console.log(`    ${type}: ${count}`);
  }

  console.log('\n  各页面评分:');
  for (const page of report.pages) {
    const statusIcon = page.status === 'OK' ? '✓' : page.status === 'WARNING' ? '⚠' : '✗';
    console.log(`    ${statusIcon} [${page.health_score}] ${page.url}`);
  }

  console.log(`\n  汇总报告: ${reportPath}`);
  console.log(`  Markdown: ${summaryPath}`);

  process.exit(report.status === 'ERROR' ? 1 : 0);
}

function generateSummaryMarkdown(report: MultiPageReport): string {
  const lines: string[] = [];
  
  lines.push(`# 多页面测试报告`);
  lines.push('');
  lines.push(`**站点**: ${report.site_url}`);
  lines.push(`**测试时间**: ${report.test_time}`);
  lines.push(`**总体健康评分**: ${report.overall_health_score}/100`);
  lines.push(`**状态**: ${report.status}`);
  lines.push('');
  
  lines.push(`## 概览`);
  lines.push('');
  lines.push(`| 指标 | 值 |`);
  lines.push(`|------|-----|`);
  lines.push(`| 页面总数 | ${report.total_pages} |`);
  lines.push(`| 成功测试 | ${report.pages_tested} |`);
  lines.push(`| 失败页面 | ${report.pages_failed} |`);
  lines.push(`| 总缺陷数 | ${report.total_defects} |`);
  lines.push(`| 最大深度 | ${report.crawl_stats.max_depth} |`);
  lines.push('');
  
  lines.push(`## 缺陷统计`);
  lines.push('');
  lines.push(`### 按严重度`);
  lines.push('');
  lines.push(`| 严重度 | 数量 |`);
  lines.push(`|--------|------|`);
  for (const [sev, count] of Object.entries(report.defects_by_severity)) {
    lines.push(`| ${sev} | ${count} |`);
  }
  lines.push('');
  
  lines.push(`### 按类型`);
  lines.push('');
  lines.push(`| 类型 | 数量 |`);
  lines.push(`|------|------|`);
  for (const [type, count] of Object.entries(report.defects_by_type)) {
    lines.push(`| ${type} | ${count} |`);
  }
  lines.push('');
  
  lines.push(`## 各页面详情`);
  lines.push('');
  lines.push(`| 页面 | 评分 | 状态 | 缺陷数 |`);
  lines.push(`|------|------|------|--------|`);
  for (const page of report.pages) {
    lines.push(`| ${page.url} | ${page.health_score} | ${page.status} | ${page.defect_count} |`);
  }
  lines.push('');
  
  return lines.join('\n');
}

main();
