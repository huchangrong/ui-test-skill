import { UITestEngine } from '../src/index';
import * as fs from 'fs';
import * as path from 'path';

async function readReport(outputDir: string) {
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
  throw new Error(`Report file not found in ${outputDir}`);
}

interface SiteTestResult {
  url: string;
  health_score: number;
  status: string;
  defect_count: number;
  defects: any[];
  phases: Record<string, number>;
}

async function testSite(url: string, mode: string, outputDir: string): Promise<SiteTestResult> {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`[ui-test-skill] 测试站点: ${url} (模式: ${mode})`);
  console.log(`${'='.repeat(60)}`);

  const engine = new UITestEngine({
    baseUrl: url,
    browserType: 'chromium',
    headless: true,
    screenshotDir: path.join(outputDir, 'screenshots'),
    dataPrefix: `test-${Date.now()}-${Buffer.from(url).toString('base64').slice(0, 8)}`,
  });

  try {
    console.log('[1/4] 初始化引擎...');
    await engine.initialize();
    console.log(`     降级级别: ${engine.getDegradationLevel()}`);
    console.log(`     降级动作: ${engine.getDegradationAction()}`);

    console.log('[2/4] 运行测试...');
    await engine.runTest(mode);
    const results = engine.getResults();
    const resultCount = Object.keys(results).length;
    console.log(`     完成维度数: ${resultCount}`);
    console.log(`     降级级别: ${engine.getDegradationLevel()}`);

    console.log('[3/4] 生成报告...');
    const reportPaths = await engine.generateReport(outputDir);
    console.log(`     摘要: ${reportPaths.summary_path}`);
    console.log(`     Markdown: ${reportPaths.health_report_path}`);
    console.log(`     HTML: ${reportPaths.html_report_path}`);

    const report = await readReport(outputDir);
    const healthScore = report.health_score ?? report.health?.score ?? 0;
    const reportStatus = report.status ?? 'UNKNOWN';
    const defectCount = report.defects?.length ?? 0;
    console.log(`     健康评分: ${healthScore}/100`);
    console.log(`     状态: ${reportStatus}`);
    console.log(`     缺陷数量: ${defectCount}`);
    console.log(`     阶段耗时: ${JSON.stringify(report.telemetry?.phases ?? {})}`);

    console.log('[4/4] 关闭引擎...');
    await engine.shutdown();

    console.log(`\n=== ${url} 测试完成 ===`);
    console.log(`状态: ${reportStatus}`);
    console.log(`评分: ${healthScore}/100`);

    if (report.defects && report.defects.length > 0) {
      console.log('\n--- 缺陷列表 ---');
      for (const defect of report.defects) {
        console.log(`  [${defect.severity}] ${defect.type}: ${defect.description?.substring(0, 80)}`);
      }
    }

    return {
      url,
      health_score: healthScore,
      status: reportStatus,
      defect_count: defectCount,
      defects: report.defects || [],
      phases: report.telemetry?.phases || {},
    };
  } catch (error: unknown) {
    console.error(`测试失败 (${url}):`, error);
    try { await engine.shutdown(); } catch {}
    return {
      url,
      health_score: 0,
      status: 'ERROR',
      defect_count: 0,
      defects: [],
      phases: {},
    };
  }
}

async function main() {
  const urls = process.env.TEST_URL
    ? process.env.TEST_URL.split(',').map(u => u.trim())
    : ['https://www.saucedemo.com/', 'https://webdriveruniversity.com/'];
  const mode = (process.env.TEST_MODE as any) || 'deep';
  const outputDir = process.env.TEST_OUTPUT || './test-output';

  console.log(`[ui-test-skill] 批量测试启动`);
  console.log(`  站点列表: ${urls.join(', ')}`);
  console.log(`  测试模式: ${mode}`);
  console.log(`  输出目录: ${outputDir}`);

  const allResults: SiteTestResult[] = [];

  for (const url of urls) {
    const hostname = new URL(url).hostname.replace(/[^a-zA-Z0-9]/g, '_');
    const siteOutputDir = path.join(outputDir, hostname);
    if (!fs.existsSync(siteOutputDir)) {
      fs.mkdirSync(siteOutputDir, { recursive: true });
    }
    const result = await testSite(url, mode, siteOutputDir);
    allResults.push(result);
  }

  const mergedReport = {
    test_time: new Date().toISOString(),
    sites: allResults,
    overall_health_score: allResults.reduce((sum, r) => sum + r.health_score, 0) / allResults.length,
    total_defects: allResults.reduce((sum, r) => sum + r.defect_count, 0),
    summary: allResults.map(r => ({
      url: r.url,
      health_score: r.health_score,
      status: r.status,
      defect_count: r.defect_count,
    })),
  };

  const summaryPath = path.join(outputDir, 'batch-summary.json');
  fs.writeFileSync(summaryPath, JSON.stringify(mergedReport, null, 2), 'utf-8');

  console.log(`\n${'#'.repeat(60)}`);
  console.log(`批量测试汇总`);
  console.log(`${'#'.repeat(60)}`);
  console.log(`  总体健康评分: ${mergedReport.overall_health_score.toFixed(1)}/100`);
  console.log(`  总缺陷数: ${mergedReport.total_defects}`);
  for (const s of mergedReport.summary) {
    console.log(`  ${s.url}: 评分=${s.health_score}, 状态=${s.status}, 缺陷=${s.defect_count}`);
  }
  console.log(`  汇总报告: ${summaryPath}`);
}

main();
