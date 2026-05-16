import { Defect, DefectAnalysis, DefectSolution } from '../types/report';

interface AnalysisRule {
  type: string;
  keywords: string[];
  causes: string[];
  solutions: DefectSolution[];
}

const analysisRules: AnalysisRule[] = [
  {
    type: 'element_not_found',
    keywords: ['not found', 'not visible', 'element not found', 'no element matching', 'cannot find'],
    causes: [
      '元素选择器与实际 DOM 结构不匹配',
      '元素可能被条件渲染，当前状态下未显示',
      '页面加载未完成时尝试访问元素',
      '元素可能被动态移除或隐藏',
    ],
    solutions: [
      {
        description: '更新选择器并添加等待策略',
        steps: [
          '检查页面 HTML 结构，确认元素的实际选择器',
          '使用 page.waitForSelector 等待元素出现',
          '添加 state: "visible" 确保元素可见后再操作',
        ],
        code_example: `// 修改前
await page.click('button.submit');

// 修改后
await page.waitForSelector('button[type="submit"]', { state: 'visible' });
await page.click('button[type="submit"]');`,
        difficulty: 'easy',
        estimated_time: '10分钟',
      },
    ],
  },
  {
    type: 'navigation_error',
    keywords: ['navigation', 'context was destroyed', 'page closed', 'execution context'],
    causes: [
      '点击操作触发了页面导航，导致执行上下文被销毁',
      'SPA 路由变化导致页面重新渲染',
      '表单提交后页面跳转',
    ],
    solutions: [
      {
        description: '处理页面导航并恢复测试上下文',
        steps: [
          '在点击前记录当前 URL',
          '点击后检测 URL 是否变化',
          '如果导航发生，使用 page.goto 返回原页面',
          '重新等待页面加载完成后再继续测试',
        ],
        code_example: `const originalUrl = page.url();
await element.click();
await page.waitForTimeout(500);

if (page.url() !== originalUrl) {
  await page.goto(originalUrl, { waitUntil: 'networkidle' });
  await waitForAppReady(page);
}`,
        difficulty: 'medium',
        estimated_time: '15分钟',
      },
    ],
  },
  {
    type: 'timeout_error',
    keywords: ['timeout', 'timed out', 'waiting for', 'exceeded'],
    causes: [
      '页面加载时间过长',
      '网络请求响应缓慢',
      '元素渲染延迟',
      '服务器响应超时',
    ],
    solutions: [
      {
        description: '增加超时时间并优化等待策略',
        steps: [
          '检查网络请求是否正常',
          '增加 waitForSelector 的超时时间',
          '使用 networkidle 等待网络请求完成',
          '考虑添加重试机制',
        ],
        code_example: `// 增加超时时间
await page.waitForSelector('#content', { 
  timeout: 30000,  // 30秒
  state: 'visible' 
});

// 或使用 networkidle
await page.waitForLoadState('networkidle');`,
        difficulty: 'easy',
        estimated_time: '5分钟',
      },
    ],
  },
  {
    type: 'accessibility_issue',
    keywords: ['missing alt', 'aria-label', 'empty button', 'missing label', 'contrast'],
    causes: [
      '图片缺少 alt 属性',
      '按钮缺少可访问性标签',
      '表单元素缺少关联的 label',
      '颜色对比度不足',
    ],
    solutions: [
      {
        description: '添加无障碍属性',
        steps: [
          '为所有图片添加有意义的 alt 属性',
          '为图标按钮添加 aria-label',
          '确保表单元素有对应的 label',
          '检查颜色对比度是否符合 WCAG 标准',
        ],
        code_example: `<!-- 修改前 -->
<img src="logo.png">
<button><svg>...</svg></button>

<!-- 修改后 -->
<img src="logo.png" alt="公司 Logo">
<button aria-label="提交表单"><svg>...</svg></button>`,
        difficulty: 'easy',
        estimated_time: '10分钟',
      },
    ],
  },
  {
    type: 'performance_issue',
    keywords: ['slow', 'performance', 'lcp', 'cls', 'fcp', 'web vitals'],
    causes: [
      '资源加载过多或过大',
      '渲染阻塞资源',
      '布局偏移',
      'JavaScript 执行时间过长',
    ],
    solutions: [
      {
        description: '优化页面性能',
        steps: [
          '压缩和优化图片资源',
          '延迟加载非关键资源',
          '减少渲染阻塞的 CSS 和 JS',
          '使用骨架屏减少布局偏移',
        ],
        code_example: `// 图片懒加载
<img loading="lazy" src="image.jpg" alt="描述">

// 预加载关键资源
<link rel="preload" href="critical.css" as="style">`,
        difficulty: 'medium',
        estimated_time: '30分钟',
      },
    ],
  },
  {
    type: 'visual_regression',
    keywords: ['screenshot', 'diff', 'visual', 'pixel', 'mismatch'],
    causes: [
      'UI 样式发生变化',
      '浏览器渲染差异',
      '动态内容导致截图不一致',
      '字体或图片加载差异',
    ],
    solutions: [
      {
        description: '更新基线截图或修复样式问题',
        steps: [
          '检查样式变更是否为预期行为',
          '如果是预期变更，更新基线截图',
          '如果是非预期变更，修复样式问题',
          '添加等待策略确保页面完全渲染后再截图',
        ],
        code_example: `// 确保页面完全渲染
await page.waitForLoadState('networkidle');
await page.waitForTimeout(1000);
await page.screenshot({ path: 'screenshot.png', fullPage: true });`,
        difficulty: 'medium',
        estimated_time: '20分钟',
      },
    ],
  },
];

export class DefectAnalyzer {
  analyze(defect: Defect): DefectAnalysis {
    const matchedRule = this.findMatchingRule(defect);
    
    if (matchedRule) {
      return {
        possible_causes: matchedRule.causes,
        root_cause: matchedRule.causes[0],
        confidence: 0.85,
        ai_generated: false,
      };
    }
    
    return this.genericAnalysis(defect);
  }

  suggestSolution(defect: Defect): DefectSolution {
    const matchedRule = this.findMatchingRule(defect);
    
    if (matchedRule && matchedRule.solutions.length > 0) {
      return matchedRule.solutions[0];
    }
    
    return this.genericSolution(defect);
  }

  categorizeDefect(defect: Defect): string {
    const typeMap: Record<string, string> = {
      'element_not_found': '交互问题',
      'navigation_error': '导航问题',
      'timeout_error': '性能问题',
      'accessibility_issue': '无障碍问题',
      'performance_issue': '性能问题',
      'visual_regression': '视觉问题',
    };
    
    const matchedRule = this.findMatchingRule(defect);
    return matchedRule ? typeMap[matchedRule.type] || '其他问题' : '其他问题';
  }

  private findMatchingRule(defect: Defect): AnalysisRule | null {
    const searchText = [
      defect.description,
      defect.execution?.error_message,
      defect.type,
    ].filter(Boolean).join(' ').toLowerCase();

    for (const rule of analysisRules) {
      for (const keyword of rule.keywords) {
        if (searchText.includes(keyword.toLowerCase())) {
          return rule;
        }
      }
    }
    
    return null;
  }

  private genericAnalysis(defect: Defect): DefectAnalysis {
    return {
      possible_causes: [
        '需要进一步调查具体原因',
        '建议查看错误日志和截图获取更多信息',
        '可能是环境配置或数据问题',
      ],
      root_cause: '未知原因',
      confidence: 0.5,
      ai_generated: false,
    };
  }

  private genericSolution(defect: Defect): DefectSolution {
    return {
      description: '需要人工调查和修复',
      steps: [
        '查看详细的错误信息和截图',
        '检查相关代码和配置',
        '在本地环境复现问题',
        '根据具体情况进行修复',
      ],
      difficulty: 'medium',
      estimated_time: '30分钟',
    };
  }
}

export const defectAnalyzer = new DefectAnalyzer();
