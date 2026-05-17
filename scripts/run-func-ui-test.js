const { UITestEngine } = require('../dist/index');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = './test-output-func-ui';

async function testSite(siteUrl, siteName) {
  console.log('\n' + '='.repeat(70));
  console.log(`测试站点: ${siteName}`);
  console.log('='.repeat(70));
  console.log(`URL: ${siteUrl}`);
  console.log(`测试范围: 功能测试 + UI测试`);

  const siteOutputDir = path.join(OUTPUT_DIR, siteName.replace(/[^a-zA-Z0-9]/g, '-'));
  if (!fs.existsSync(siteOutputDir)) {
    fs.mkdirSync(siteOutputDir, { recursive: true });
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    const isSaucedemo = siteUrl.includes('saucedemo.com');
    
    if (isSaucedemo) {
      console.log('\n[登录] saucedemo.com...');
      await page.goto('https://www.saucedemo.com/', { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(1000);
      
      await page.fill('#user-name', 'standard_user');
      await page.fill('#password', 'secret_sauce');
      await page.click('#login-button');
      await page.waitForTimeout(2000);
      console.log(`  登录成功: ${page.url()}`);
    } else {
      await page.goto(siteUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(1000);
    }

    const testUrl = page.url();
    const title = await page.title();
    console.log(`  页面标题: ${title}`);

    const results = {
      site: siteName,
      url: testUrl,
      title: title,
      timestamp: new Date().toISOString(),
      functional: null,
      ui: null,
    };

    console.log('\n[功能测试] 点击交互、元素状态、用户流程...');
    const funcEngine = new UITestEngine({
      baseUrl: testUrl,
      browserType: 'chromium',
      headless: true,
      screenshotDir: path.join(siteOutputDir, 'func-screenshots'),
      dataPrefix: `func-${Date.now()}`,
      skipTargetReachabilityCheck: true,
    });

    await funcEngine.initialize();
    const funcPage = funcEngine['pageManager']?.getPage();
    if (funcPage) {
      const cookies = await context.cookies();
      await funcPage.context().addCookies(cookies);
      await funcPage.goto(testUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
      await funcPage.waitForTimeout(1000);
    }

    await funcEngine.runTest('interaction');
    const funcResults = funcEngine.getResults();
    
    results.functional = {
      click_effects: funcResults.click_effects?.map(r => ({
        selector: r.selector,
        status: r.aggregate_status,
        response_time_ms: r.response_detection?.response_time_ms,
        dom_mutations: r.response_detection?.dimensions?.dom_mutations,
        visual_change: r.response_detection?.dimensions?.visual_change,
      })) || [],
      summary: {
        total_clicks: funcResults.click_effects?.length || 0,
        successful: funcResults.click_effects?.filter(r => r.aggregate_status === 'EXPECTED_CHANGE').length || 0,
        errors: funcResults.click_effects?.filter(r => r.aggregate_status === 'ERROR').length || 0,
        no_response: funcResults.click_effects?.filter(r => r.aggregate_status === 'NO_RESPONSE').length || 0,
        unexpected: funcResults.click_effects?.filter(r => r.aggregate_status === 'UNEXPECTED_CHANGE').length || 0,
      },
    };

    console.log(`  点击测试: ${results.functional.summary.total_clicks} 次`);
    console.log(`    - 成功: ${results.functional.summary.successful}`);
    console.log(`    - 错误: ${results.functional.summary.errors}`);
    console.log(`    - 无响应: ${results.functional.summary.no_response}`);
    console.log(`    - 意外变化: ${results.functional.summary.unexpected}`);

    await funcEngine.shutdown();

    console.log('\n[UI测试] 布局验证、视觉回归、响应式检查...');
    const uiEngine = new UITestEngine({
      baseUrl: testUrl,
      browserType: 'chromium',
      headless: true,
      screenshotDir: path.join(siteOutputDir, 'ui-screenshots'),
      dataPrefix: `ui-${Date.now()}`,
      skipTargetReachabilityCheck: true,
    });

    await uiEngine.initialize();
    const uiPage = uiEngine['pageManager']?.getPage();
    if (uiPage) {
      const cookies = await context.cookies();
      await uiPage.context().addCookies(cookies);
      await uiPage.goto(testUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
      await uiPage.waitForTimeout(1000);
    }

    await uiEngine.runTest('layout');
    const uiResults = uiEngine.getResults();
    
    results.ui = {
      layout_checks: uiResults.layout_checks?.map(r => ({
        viewport: r.viewport,
        violations: r.violations?.length || 0,
        violation_types: [...new Set(r.violations?.map(v => v.type) || [])],
      })) || [],
      responsive_images: uiResults.responsive_images?.issues?.length || 0,
      console_errors: uiResults.console_errors?.error_count || 0,
      summary: {
        total_violations: uiResults.layout_checks?.reduce((sum, r) => sum + (r.violations?.length || 0), 0) || 0,
        viewports_tested: uiResults.layout_checks?.length || 0,
      },
    };

    console.log(`  布局测试: ${results.ui.summary.viewports_tested} 个视口`);
    console.log(`  布局违规: ${results.ui.summary.total_violations} 个`);
    console.log(`  响应式图片问题: ${results.ui.responsive_images} 个`);
    console.log(`  控制台错误: ${results.ui.console_errors} 个`);

    await uiEngine.shutdown();

    const reportPath = path.join(siteOutputDir, 'func-ui-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(results, null, 2), 'utf-8');
    console.log(`\n报告已保存: ${reportPath}`);

    return results;

  } catch (error) {
    console.error('测试错误:', error.message);
    return { site: siteName, error: error.message };
  } finally {
    await browser.close();
  }
}

async function main() {
  console.log('╔' + '═'.repeat(68) + '╗');
  console.log('║' + ' 功能与UI测试'.padEnd(68) + '║');
  console.log('╚' + '═'.repeat(68) + '╝');

  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const sites = [
    { url: 'https://www.saucedemo.com/', name: 'SauceDemo' },
    { url: 'https://webdriveruniversity.com/', name: 'WebDriverUniversity' },
  ];

  const allResults = [];

  for (const site of sites) {
    const result = await testSite(site.url, site.name);
    allResults.push(result);
  }

  console.log('\n' + '#'.repeat(70));
  console.log('测试汇总');
  console.log('#'.repeat(70));

  for (const result of allResults) {
    console.log(`\n【${result.site}】`);
    if (result.error) {
      console.log(`  错误: ${result.error}`);
    } else {
      console.log(`  URL: ${result.url}`);
      console.log(`  功能测试:`);
      console.log(`    - 点击总数: ${result.functional?.summary?.total_clicks || 0}`);
      console.log(`    - 成功: ${result.functional?.summary?.successful || 0}`);
      console.log(`    - 错误: ${result.functional?.summary?.errors || 0}`);
      console.log(`  UI测试:`);
      console.log(`    - 视口数: ${result.ui?.summary?.viewports_tested || 0}`);
      console.log(`    - 布局违规: ${result.ui?.summary?.total_violations || 0}`);
    }
  }

  const summaryPath = path.join(OUTPUT_DIR, 'summary.json');
  fs.writeFileSync(summaryPath, JSON.stringify({ timestamp: new Date().toISOString(), sites: allResults }, null, 2), 'utf-8');
  console.log(`\n汇总报告: ${summaryPath}`);
}

main();
