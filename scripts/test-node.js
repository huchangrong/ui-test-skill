const { UITestEngine, PageCrawler } = require('../dist/index');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function main() {
  const siteUrl = process.env.TEST_URL || 'https://www.saucedemo.com/';
  
  console.log('='.repeat(70));
  console.log('UI Test Skill - 多页面完整测试 (Node.js)');
  console.log('='.repeat(70));
  console.log(`  目标站点: ${siteUrl}`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    console.log('\n[1/2] 登录 saucedemo.com...');
    await page.goto('https://www.saucedemo.com/', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(1000);
    
    await page.fill('#user-name', 'standard_user');
    await page.fill('#password', 'secret_sauce');
    await page.click('#login-button');
    await page.waitForTimeout(2000);
    
    console.log(`  当前URL: ${page.url()}`);
    console.log(`  页面标题: ${await page.title()}`);
    
    console.log('\n[2/2] 运行测试...');
    
    const outputDir = './test-output-node';
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    const engine = new UITestEngine({
      baseUrl: page.url(),
      browserType: 'chromium',
      headless: true,
      screenshotDir: path.join(outputDir, 'screenshots'),
      dataPrefix: `test-${Date.now()}`,
      skipTargetReachabilityCheck: true,
    });
    
    await engine.initialize();
    
    const enginePage = engine['pageManager']?.getPage();
    if (enginePage) {
      const cookies = await context.cookies();
      await enginePage.context().addCookies(cookies);
      await enginePage.goto(page.url(), { waitUntil: 'domcontentloaded', timeout: 10000 });
      await enginePage.waitForTimeout(1000);
    }
    
    await engine.runTest('deep');
    await engine.generateReport(outputDir);
    
    const reportPath = path.join(outputDir, 'test-report.json');
    if (fs.existsSync(reportPath)) {
      const report = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
      console.log('\n' + '#'.repeat(70));
      console.log('测试结果');
      console.log('#'.repeat(70));
      console.log(`  健康评分: ${report.health_score ?? report.health?.score ?? 'N/A'}/100`);
      console.log(`  状态: ${report.status ?? 'N/A'}`);
      console.log(`  缺陷数: ${report.defects?.length ?? 0}`);
    }
    
    await engine.shutdown();
    
  } catch (error) {
    console.error('错误:', error);
  } finally {
    await browser.close();
  }
}

main();
