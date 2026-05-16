const { createSkill } = require('./dist');
const fs = require('fs');
const path = require('path');

async function main() {
  const outputDir = './test-output-compliance';
  const targetUrl = 'http://localhost:5173/compliance/';

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  console.log('🚀 初始化 UI Test Engine...');
  console.log(`🎯 目标: ${targetUrl}`);

  const engine = await createSkill({
    baseUrl: targetUrl,
    browserType: 'chromium',
    screenshotDir: path.join(outputDir, 'screenshots'),
    viewport: { width: 1280, height: 720 },
  });

  console.log('✅ Engine 初始化完成');
  console.log('🔬 开始执行 FULL (deep) 测试...');

  try {
    await engine.runTest('full');
    const reportPaths = await engine.generateReport(outputDir);

    console.log('\n📊 报告已生成:');
    console.log(`  JSON: ${reportPaths.health_report_path}`);
    console.log(`  MD:   ${reportPaths.summary_path}`);
    console.log(`  HTML: ${reportPaths.html_report_path}`);

    const report = JSON.parse(fs.readFileSync(reportPaths.health_report_path, 'utf-8'));

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📈 健康评分: ${report.health_score}/100`);
    console.log(`📌 状态: ${report.status}`);
    console.log(`⚠️  降级等级: ${report.degradation_level}`);
    console.log('\n📋 缺陷摘要:');
    const summary = report.summary || {};
    console.log(`   Critical: ${summary.critical_defects || 0}`);
    console.log(`   High:     ${summary.high_defects || 0}`);
    console.log(`   Medium:   ${summary.medium_defects || 0}`);
    console.log(`   Low:      ${summary.low_defects || 0}`);

    if (report.defects && report.defects.length > 0) {
      console.log('\n🔍 缺陷详情 (前20条):');
      report.defects.slice(0, 20).forEach((d, i) => {
        console.log(`  [${i + 1}] [${d.severity}] ${d.type} — ${d.description}`);
        if (d.solution) console.log(`      💡 ${d.solution}`);
      });
    }

    if (report.telemetry) {
      console.log('\n⏱️ 各阶段耗时:');
      Object.entries(report.telemetry.phases || {}).forEach(([k, v]) => {
        console.log(`   ${k}: ${v}ms`);
      });
    }

    console.log('\n📁 截图/产物:');
    const screenshotsDir = path.join(outputDir, 'screenshots');
    if (fs.existsSync(screenshotsDir)) {
      fs.readdirSync(screenshotsDir).forEach(f => console.log(`   screenshots/${f}`));
    }

    console.log('\n✅ 测试完成');
  } catch (err) {
    console.error('❌ 测试执行失败:', err.message);
    console.error(err.stack);
    process.exitCode = 1;
  } finally {
    await engine.shutdown();
    console.log('🔒 Engine 已关闭');
  }
}

main();
