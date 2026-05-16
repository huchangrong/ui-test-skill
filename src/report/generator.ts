import * as fs from 'fs';
import * as path from 'path';
import { UIHealthReport, Defect } from '../types/report';
import { defectAnalyzer } from './defect-analyzer';

export class ReportGenerator {
  private outputDir: string;

  constructor(outputDir: string) {
    this.outputDir = outputDir;
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  }

  generateJSON(report: UIHealthReport): string {
    const filePath = path.join(this.outputDir, 'test-report.json');
    fs.writeFileSync(filePath, JSON.stringify(report, null, 2));
    return filePath;
  }

  generateMarkdown(report: UIHealthReport): string {
    const content = this.generateDetailedMarkdown(report);
    const filePath = path.join(this.outputDir, 'test-report.md');
    fs.writeFileSync(filePath, content);
    return filePath;
  }

  generateHTML(report: UIHealthReport): string {
    const content = this.generateHTMLContent(report);
    const filePath = path.join(this.outputDir, 'test-report.html');
    fs.writeFileSync(filePath, content);
    return filePath;
  }

  generateAll(report: UIHealthReport): { json: string; md: string; html: string } {
    return {
      json: this.generateJSON(report),
      md: this.generateMarkdown(report),
      html: this.generateHTML(report),
    };
  }

  generateDetailedMarkdown(report: UIHealthReport): string {
    const lines: string[] = [];
    
    lines.push('# UI 测试报告');
    lines.push('');
    lines.push('## 执行摘要');
    lines.push('');
    lines.push(`- **测试时间**: ${new Date(report.timestamp).toLocaleString('zh-CN')}`);
    lines.push(`- **运行 ID**: ${report.run_id}`);
    lines.push(`- **状态**: ${this.getStatusEmoji(report.status)} ${report.status}`);
    lines.push(`- **健康度**: ${report.health_score}/100`);
    lines.push('');
    
    if (report.environment) {
      lines.push('### 测试环境');
      lines.push('');
      lines.push(`- **浏览器**: ${report.environment.browser || '-'}`);
      lines.push(`- **视口**: ${report.environment.viewport || '-'}`);
      lines.push(`- **基础 URL**: ${report.environment.base_url || '-'}`);
      lines.push('');
    }
    
    if (report.summary) {
      lines.push('### 测试结果统计');
      lines.push('');
      lines.push('| 状态 | 数量 |');
      lines.push('|------|------|');
      lines.push(`| ✅ 通过 | ${report.summary.passed_pages} |`);
      lines.push(`| ❌ 失败 | ${report.summary.failed_pages} |`);
      lines.push(`| 📊 总计 | ${report.summary.total_pages} |`);
      lines.push('');
      
      lines.push('### 缺陷统计');
      lines.push('');
      lines.push('| 严重程度 | 数量 |');
      lines.push('|---------|------|');
      lines.push(`| 🔴 Critical | ${report.summary.critical_defects} |`);
      lines.push(`| 🟠 High | ${report.summary.high_defects} |`);
      lines.push(`| 🟡 Medium | ${report.summary.medium_defects} |`);
      lines.push(`| 🟢 Low | ${report.summary.low_defects} |`);
      lines.push('');
    }
    
    if (report.defects && report.defects.length > 0) {
      lines.push('---');
      lines.push('');
      lines.push('## 问题概览');
      lines.push('');
      lines.push('| ID | 严重程度 | 类型 | 测试用例 | 页面 |');
      lines.push('|----|---------|------|---------|------|');
      
      for (const defect of report.defects) {
        const pageName = defect.location?.url?.split('/').pop() || '-';
        lines.push(`| ${defect.id} | ${defect.severity} | ${defect.type} | ${defect.test_case?.name || '-'} | ${pageName} |`);
      }
      lines.push('');
      
      lines.push('---');
      lines.push('');
      lines.push('## 问题详情');
      lines.push('');
      
      for (const defect of report.defects) {
        lines.push(this.generateDefectSection(defect));
      }
    }
    
    if (report.pages && report.pages.length > 0) {
      lines.push('---');
      lines.push('');
      lines.push('## 页面测试结果');
      lines.push('');
      lines.push('| 页面 | 状态 | 耗时 | DOM节点 | 缺陷数 |');
      lines.push('|------|------|------|---------|--------|');
      
      for (const page of report.pages) {
        const status = page.status === 'passed' ? '✅' : '❌';
        lines.push(`| ${page.name} | ${status} | ${(page.duration_ms / 1000).toFixed(2)}s | ${page.metrics?.domNodes || '-'} | ${page.defects.length} |`);
      }
      lines.push('');
    }
    
    lines.push('---');
    lines.push('');
    lines.push(`*报告生成时间: ${new Date().toLocaleString('zh-CN')}*`);
    
    return lines.join('\n');
  }

  generateAnalysisReport(defects: Defect[]): string {
    const lines: string[] = [];
    
    lines.push('# 问题分析报告');
    lines.push('');
    lines.push(`生成时间: ${new Date().toLocaleString('zh-CN')}`);
    lines.push(`问题总数: ${defects.length}`);
    lines.push('');
    
    const groupedByType = this.groupDefectsByType(defects);
    
    for (const [type, typeDefects] of Object.entries(groupedByType)) {
      lines.push(`## ${type} (${typeDefects.length} 个)`);
      lines.push('');
      
      for (const defect of typeDefects) {
        lines.push(`### ${defect.id}`);
        lines.push('');
        lines.push(`**描述**: ${defect.description}`);
        lines.push('');
        
        if (defect.analysis) {
          lines.push('**可能原因**:');
          lines.push('');
          for (const cause of defect.analysis.possible_causes) {
            lines.push(`- ${cause}`);
          }
          lines.push('');
        }
        
        if (defect.solution) {
          lines.push('**解决方案**:');
          lines.push('');
          lines.push(`${defect.solution.description}`);
          lines.push('');
          
          if (defect.solution.steps) {
            for (let i = 0; i < defect.solution.steps.length; i++) {
              lines.push(`${i + 1}. ${defect.solution.steps[i]}`);
            }
            lines.push('');
          }
        }
      }
    }
    
    return lines.join('\n');
  }

  generateSolutionReport(defects: Defect[]): string {
    const lines: string[] = [];
    
    lines.push('# 解决方案报告');
    lines.push('');
    lines.push(`生成时间: ${new Date().toLocaleString('zh-CN')}`);
    lines.push('');
    
    for (const defect of defects) {
      if (!defect.solution) continue;
      
      lines.push(`## ${defect.id}: ${defect.description.substring(0, 50)}...`);
      lines.push('');
      
      lines.push(`**难度**: ${defect.solution.difficulty}`);
      lines.push(`**预估时间**: ${defect.solution.estimated_time || '-'}`);
      lines.push('');
      
      lines.push('**解决步骤**:');
      lines.push('');
      for (let i = 0; i < defect.solution.steps.length; i++) {
        lines.push(`${i + 1}. ${defect.solution.steps[i]}`);
      }
      lines.push('');
      
      if (defect.solution.code_example) {
        lines.push('**代码示例**:');
        lines.push('');
        lines.push('```javascript');
        lines.push(defect.solution.code_example);
        lines.push('```');
        lines.push('');
      }
    }
    
    return lines.join('\n');
  }

  generateExecutiveSummary(report: UIHealthReport): string {
    const lines: string[] = [];
    
    lines.push('# 执行摘要');
    lines.push('');
    lines.push(`## 测试概览`);
    lines.push('');
    lines.push(`- **状态**: ${this.getStatusEmoji(report.status)} ${report.status}`);
    lines.push(`- **健康度**: ${report.health_score}/100`);
    lines.push(`- **测试时间**: ${new Date(report.timestamp).toLocaleString('zh-CN')}`);
    lines.push('');
    
    if (report.summary) {
      const passRate = ((report.summary.passed_pages / report.summary.total_pages) * 100).toFixed(1);
      lines.push(`- **通过率**: ${passRate}%`);
      lines.push(`- **页面数**: ${report.summary.total_pages}`);
      lines.push(`- **缺陷数**: ${report.summary.total_defects}`);
      lines.push('');
      
      lines.push('## 风险评估');
      lines.push('');
      
      if (report.summary.critical_defects > 0) {
        lines.push(`🔴 **高风险**: 发现 ${report.summary.critical_defects} 个严重缺陷，需要立即处理`);
      }
      if (report.summary.high_defects > 0) {
        lines.push(`🟠 **中风险**: 发现 ${report.summary.high_defects} 个高优先级缺陷，建议尽快处理`);
      }
      if (report.summary.medium_defects > 0) {
        lines.push(`🟡 **低风险**: 发现 ${report.summary.medium_defects} 个中等优先级缺陷，建议计划处理`);
      }
      if (report.summary.low_defects > 0) {
        lines.push(`🟢 **信息**: 发现 ${report.summary.low_defects} 个低优先级问题，可择机处理`);
      }
      lines.push('');
      
      lines.push('## 建议');
      lines.push('');
      
      if (report.health_score >= 80) {
        lines.push('✅ 系统整体健康，可以继续开发和部署');
      } else if (report.health_score >= 60) {
        lines.push('⚠️ 系统存在一些问题，建议在发布前修复高优先级缺陷');
      } else {
        lines.push('❌ 系统存在严重问题，建议暂停发布并优先修复关键缺陷');
      }
    }
    
    return lines.join('\n');
  }

  private generateDefectSection(defect: Defect): string {
    const lines: string[] = [];
    
    const title = defect.description.length > 50 
      ? defect.description.substring(0, 50) + '...' 
      : defect.description;
    
    lines.push(`### ${defect.id}: ${title}`);
    lines.push('');
    
    lines.push('#### 测试用例信息');
    lines.push('');
    lines.push(`- **用例名称**: ${defect.test_case?.name || '-'}`);
    lines.push(`- **分类**: ${defect.test_case?.category || '-'}`);
    lines.push(`- **优先级**: ${defect.test_case?.priority || '-'}`);
    lines.push('');
    
    lines.push('#### 执行结果');
    lines.push('');
    lines.push(`- **状态**: ❌ 失败`);
    lines.push(`- **耗时**: ${defect.execution?.duration_ms || 0}ms`);
    
    if (defect.execution?.error_message) {
      lines.push(`- **错误消息**: \`${defect.execution.error_message}\``);
    }
    lines.push('');
    
    lines.push('#### 问题定位');
    lines.push('');
    lines.push(`- **页面 URL**: ${defect.location?.url || '-'}`);
    
    if (defect.location?.selector) {
      lines.push(`- **选择器**: \`${defect.location.selector}\``);
    }
    if (defect.location?.dom_path) {
      lines.push(`- **DOM 路径**: \`${defect.location.dom_path}\``);
    }
    lines.push('');
    
    lines.push('#### 错误上下文');
    lines.push('');
    
    if (defect.context?.environment) {
      lines.push(`- **测试环境**: ${defect.context.environment.browser || '-'} ${defect.context.environment.viewport || '-'}`);
    }
    
    if (defect.context?.comparison) {
      lines.push(`- **预期结果**: ${defect.context.comparison.expected || '-'}`);
      lines.push(`- **实际结果**: ${defect.context.comparison.actual || '-'}`);
    }
    lines.push('');
    
    if (defect.analysis) {
      lines.push('#### 问题分析');
      lines.push('');
      lines.push('**可能原因**:');
      lines.push('');
      
      for (let i = 0; i < defect.analysis.possible_causes.length; i++) {
        lines.push(`${i + 1}. ${defect.analysis.possible_causes[i]}`);
      }
      lines.push('');
      
      if (defect.analysis.root_cause) {
        lines.push(`**根本原因**: ${defect.analysis.root_cause}`);
        lines.push('');
      }
    }
    
    if (defect.solution) {
      lines.push('#### 解决方案建议');
      lines.push('');
      lines.push(`**难度**: ${defect.solution.difficulty} | **预估时间**: ${defect.solution.estimated_time || '-'}`);
      lines.push('');
      lines.push('**解决步骤**:');
      lines.push('');
      
      for (let i = 0; i < defect.solution.steps.length; i++) {
        lines.push(`${i + 1}. ${defect.solution.steps[i]}`);
      }
      lines.push('');
      
      if (defect.solution.code_example) {
        lines.push('**代码示例**:');
        lines.push('');
        lines.push('```javascript');
        lines.push(defect.solution.code_example);
        lines.push('```');
        lines.push('');
      }
    }
    
    lines.push('---');
    lines.push('');
    
    return lines.join('\n');
  }

  generateHTMLContent(report: UIHealthReport): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>UI 测试报告</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; background: #f5f5f5; }
    .container { max-width: 1200px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px; margin-bottom: 20px; }
    .header h1 { font-size: 28px; margin-bottom: 10px; }
    .header .meta { opacity: 0.9; font-size: 14px; }
    .card { background: white; border-radius: 10px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
    .card h2 { font-size: 20px; margin-bottom: 15px; color: #333; border-bottom: 2px solid #667eea; padding-bottom: 10px; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; margin-bottom: 20px; }
    .stat { text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px; }
    .stat .value { font-size: 32px; font-weight: bold; color: #667eea; }
    .stat .label { font-size: 12px; color: #666; text-transform: uppercase; }
    .health-score { width: 120px; height: 120px; border-radius: 50%; background: conic-gradient(#4CAF50 ${report.health_score}%, #e0e0e0 0); display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; }
    .health-score .inner { width: 100px; height: 100px; background: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #eee; }
    th { background: #f8f9fa; font-weight: 600; }
    tr:hover { background: #f8f9fa; }
    .badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 600; }
    .badge-critical { background: #ffebee; color: #c62828; }
    .badge-high { background: #fff3e0; color: #ef6c00; }
    .badge-medium { background: #fff8e1; color: #f9a825; }
    .badge-low { background: #e8f5e9; color: #2e7d32; }
    .defect { border-left: 4px solid #667eea; padding-left: 15px; margin-bottom: 20px; }
    .defect h3 { font-size: 16px; margin-bottom: 10px; }
    .defect .info { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-bottom: 15px; }
    .defect .info-item { font-size: 13px; }
    .defect .info-item strong { color: #666; }
    .solution { background: #f0f7ff; padding: 15px; border-radius: 8px; margin-top: 15px; }
    .solution h4 { font-size: 14px; margin-bottom: 10px; color: #1976d2; }
    .solution ol { margin-left: 20px; }
    .solution li { margin-bottom: 5px; font-size: 13px; }
    pre { background: #2d2d2d; color: #f8f8f2; padding: 15px; border-radius: 8px; overflow-x: auto; margin-top: 10px; font-size: 13px; }
    .status-ok { color: #4CAF50; }
    .status-warning { color: #FF9800; }
    .status-error { color: #f44336; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>UI 测试报告</h1>
      <div class="meta">
        测试时间: ${new Date(report.timestamp).toLocaleString('zh-CN')} | 
        运行 ID: ${report.run_id} | 
        状态: <span class="status-${report.status.toLowerCase()}">${report.status}</span>
      </div>
    </div>
    
    <div class="stats">
      <div class="stat">
        <div class="health-score">
          <div class="inner">${report.health_score}</div>
        </div>
        <div class="label">健康度</div>
      </div>
      <div class="stat">
        <div class="value">${report.summary?.total_pages || 0}</div>
        <div class="label">测试页面</div>
      </div>
      <div class="stat">
        <div class="value">${report.summary?.passed_pages || 0}</div>
        <div class="label">通过</div>
      </div>
      <div class="stat">
        <div class="value">${report.summary?.failed_pages || 0}</div>
        <div class="label">失败</div>
      </div>
      <div class="stat">
        <div class="value">${report.summary?.total_defects || 0}</div>
        <div class="label">缺陷数</div>
      </div>
    </div>
    
    ${report.defects && report.defects.length > 0 ? `
    <div class="card">
      <h2>问题详情</h2>
      ${report.defects.map(defect => `
        <div class="defect">
          <h3>${defect.id}: ${defect.description.substring(0, 80)}${defect.description.length > 80 ? '...' : ''}</h3>
          <div class="info">
            <div class="info-item"><strong>严重程度:</strong> <span class="badge badge-${defect.severity}">${defect.severity}</span></div>
            <div class="info-item"><strong>类型:</strong> ${defect.type}</div>
            <div class="info-item"><strong>测试用例:</strong> ${defect.test_case?.name || '-'}</div>
            <div class="info-item"><strong>页面:</strong> ${defect.location?.url?.split('/').pop() || '-'}</div>
          </div>
          ${defect.analysis ? `
          <div class="info">
            <div class="info-item"><strong>可能原因:</strong> ${defect.analysis.possible_causes[0] || '-'}</div>
          </div>
          ` : ''}
          ${defect.solution ? `
          <div class="solution">
            <h4>💡 解决方案 (${defect.solution.difficulty} | ${defect.solution.estimated_time || '-'})</h4>
            <ol>
              ${defect.solution.steps.map(step => `<li>${step}</li>`).join('')}
            </ol>
            ${defect.solution.code_example ? `<pre><code>${defect.solution.code_example}</code></pre>` : ''}
          </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
    ` : ''}
    
    ${report.pages && report.pages.length > 0 ? `
    <div class="card">
      <h2>页面测试结果</h2>
      <table>
        <thead>
          <tr>
            <th>页面</th>
            <th>状态</th>
            <th>耗时</th>
            <th>DOM节点</th>
            <th>缺陷数</th>
          </tr>
        </thead>
        <tbody>
          ${report.pages.map(page => `
            <tr>
              <td>${page.name}</td>
              <td>${page.status === 'passed' ? '✅' : '❌'}</td>
              <td>${(page.duration_ms / 1000).toFixed(2)}s</td>
              <td>${page.metrics?.domNodes || '-'}</td>
              <td>${page.defects.length}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ` : ''}
  </div>
</body>
</html>`;
  }

  private getStatusEmoji(status: string): string {
    const emojis: Record<string, string> = {
      OK: '✅',
      WARNING: '⚠️',
      ERROR: '❌',
    };
    return emojis[status] || '❓';
  }

  private groupDefectsByType(defects: Defect[]): Record<string, Defect[]> {
    const grouped: Record<string, Defect[]> = {};
    
    for (const defect of defects) {
      const type = defect.type || 'unknown';
      if (!grouped[type]) {
        grouped[type] = [];
      }
      grouped[type].push(defect);
    }
    
    return grouped;
  }
}

export function createReportGenerator(outputDir: string): ReportGenerator {
  return new ReportGenerator(outputDir);
}
