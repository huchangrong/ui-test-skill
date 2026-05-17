import { v4 as uuidv4 } from 'uuid';
import type { Defect, DefectLocation, DefectEvidence, DefectContext } from '../types/report';
import type { CapabilityResultMap } from '../types/capability-results';
import type { VisualDiffResult, VisualDiffRegion } from '../capabilities/layout/visual-regression';
import type { LayoutCheckResult, LayoutViolation } from '../capabilities/layout/check-layout';
import type { ClickEffectReport } from '../types/click-effect';
import type { VitalsAggregated } from '../capabilities/performance/web-vitals';
import type { A11yAuditResult, A11yViolation } from '../capabilities/accessibility/a11y-audit';
import type { ConsoleErrorsReport, ConsoleEntry } from '../capabilities/layout/console-errors';
import type { ResponsiveImageReport, ResponsiveImageIssue } from '../capabilities/layout/responsive-images';
import { PERFORMANCE_THRESHOLDS, rateMetric } from '../capabilities/performance/web-vitals';

function makeId(): string {
  return `defect-${uuidv4().slice(0, 8)}`;
}

function visualDiffRegionToDefect(
  region: VisualDiffRegion,
  result: VisualDiffResult,
  idx: number
): Defect {
  const pct = region.diff_percentage;
  const severity: Defect['severity'] = pct > 20 ? 'critical' : pct > 10 ? 'high' : pct > 5 ? 'medium' : 'low';
  return {
    id: makeId(),
    severity,
    type: 'visual_regression',
    sub_type: 'pixel_diff',
    description: `Visual diff region ${idx + 1}: ${pct}% pixels differ at (${region.x}, ${region.y}) size ${region.width}x${region.height}`,
    location: { url: result.current_path },
    evidence: {
      diff_image: result.diff_path,
      screenshot_before: result.baseline_path,
      screenshot_after: result.current_path,
      raw_data: { region },
    },
    context: {
      comparison: { expected: 'Matches baseline', actual: `${pct}% pixel difference` },
      source_capability: 'visual-regression',
    },
    ai_assisted: result.ai_assisted,
  };
}

export function mapVisualRegressionToDefects(result: VisualDiffResult): Defect[] {
  const defects: Defect[] = [];

  if (result.is_regression && result.diff_regions.length > 0) {
    for (let i = 0; i < result.diff_regions.length; i++) {
      defects.push(visualDiffRegionToDefect(result.diff_regions[i], result, i));
    }
  }

  if (result.is_regression) {
    const totalPct = result.total_diff_percentage;
    const severity: Defect['severity'] = totalPct > 20 ? 'critical' : totalPct > 10 ? 'high' : totalPct > 5 ? 'medium' : 'low';
    defects.push({
      id: makeId(),
      severity,
      type: 'visual_regression',
      sub_type: result.diff_method === 'ai_visual' ? 'ai_visual_diff' : 'pixel_diff',
      description: `Page visual regression detected: ${totalPct}% total pixel difference (${result.diff_regions.length} regions)`,
      location: { url: result.current_path },
      evidence: {
        diff_image: result.diff_path,
        screenshot_before: result.baseline_path,
        screenshot_after: result.current_path,
        raw_data: {
          total_diff_percentage: result.total_diff_percentage,
          diff_regions_count: result.diff_regions.length,
          diff_method: result.diff_method,
        },
      },
      context: {
        comparison: { expected: 'Matches baseline', actual: `${totalPct}% total difference` },
        source_capability: 'visual-regression',
      },
      ai_assisted: result.ai_assisted,
    });
  }

  return defects;
}

export function mapLayoutViolationsToDefects(results: LayoutCheckResult[]): Defect[] {
  const defects: Defect[] = [];

  for (const result of results) {
    for (const violation of result.violations) {
      const location: DefectLocation = {
        selector: violation.selector,
        url: result.screenshot_path,
      };
      const evidence: DefectEvidence = {
        screenshot_after: result.screenshot_path,
        raw_data: { rect: violation.rect, viewport: result.viewport },
      };
      const context: DefectContext = {
        environment: {
          viewport: `${result.viewport.name} (${result.viewport.width}x${result.viewport.height})`,
          url: result.screenshot_path,
        },
        comparison: { expected: 'No layout violation', actual: violation.description },
        source_capability: 'layout-validation',
      };

      defects.push({
        id: makeId(),
        severity: violation.severity,
        type: 'layout_shift',
        sub_type: violation.type,
        description: violation.description,
        location,
        evidence,
        context,
      });
    }
  }

  return defects;
}

export function mapClickEffectToDefects(reports: ClickEffectReport[]): Defect[] {
  const defects: Defect[] = [];

  for (const report of reports) {
    if (report.aggregate_status === 'EXPECTED_CHANGE') continue;

    let severity: Defect['severity'];
    let subType: string;

    switch (report.aggregate_status) {
      case 'ERROR':
        severity = 'critical';
        subType = 'interaction_error';
        break;
      case 'NO_RESPONSE':
        severity = 'high';
        subType = 'no_response';
        break;
      case 'UNEXPECTED_CHANGE':
        if (report.response_detection?.status === 'RESPONDED' && report.error_detection?.status !== 'PAGE_CRASHED') {
          severity = 'medium';
        } else {
          severity = 'high';
        }
        subType = 'unexpected_change';
        break;
      case 'DEGRADED_OBSERVATION':
        severity = 'medium';
        subType = 'degraded_observation';
        break;
      default:
        severity = 'medium';
        subType = 'unknown';
    }

    const location: DefectLocation = {
      selector: report.selector,
    };

    const context: DefectContext = {
      input_parameters: { selector: report.selector, intent: report.intent },
      comparison: { expected: 'Element responds correctly', actual: report.aggregate_status },
      source_capability: 'click-observation',
    };

    const evidence: DefectEvidence = {
      raw_data: {
        pre_click: report.pre_click_validation ? {
          hit_target: report.pre_click_validation.hit_target?.status,
          timing_validity: report.pre_click_validation.timing_validity?.status,
          accessibility: report.pre_click_validation.accessibility?.status,
        } : undefined,
        response: report.response_detection ? {
          status: report.response_detection.status,
          response_time_ms: report.response_detection.response_time_ms,
          url_changed: report.response_detection.dimensions?.url_changed,
          dom_mutations: report.response_detection.dimensions?.dom_mutations,
          visual_change: report.response_detection.dimensions?.visual_change,
        } : undefined,
        error_detection: report.error_detection ? {
          status: report.error_detection.status,
          console_errors: report.error_detection.signals?.console_errors,
          network_errors: report.error_detection.signals?.network_errors,
          page_crashed: report.error_detection.signals?.page_crashed,
        } : undefined,
      },
    };

    let description = `Click on "${report.selector}" resulted in ${report.aggregate_status}`;
    if (report.response_detection) {
      description += ` (response: ${report.response_detection.status}, ${report.response_detection.response_time_ms}ms)`;
    }
    if (report.error_detection && report.error_detection.status !== 'CLEAN') {
      description += ` [errors: ${report.error_detection.status}]`;
    }

    defects.push({
      id: makeId(),
      severity,
      type: 'interaction',
      sub_type: subType,
      description,
      location,
      evidence,
      context,
      ai_assisted: report.ai_assisted,
    });
  }

  return defects;
}

export function mapWebVitalsToDefects(vitals: VitalsAggregated): Defect[] {
  const defects: Defect[] = [];

  for (const [name, value] of Object.entries(vitals.p75)) {
    const rating = rateMetric(name, value);
    if (rating === 'good') continue;

    const thresholds = PERFORMANCE_THRESHOLDS[name];
    let severity: Defect['severity'];
    if (rating === 'poor') {
      severity = value > (thresholds?.['needs-improvement'] ?? thresholds?.poor ?? Infinity) * 2
        ? 'high' : 'medium';
    } else {
      severity = 'low';
    }

    const unit = name === 'CLS' ? '' : 'ms';
    const expected = thresholds ? `${thresholds.good}${unit}` : 'within threshold';

    defects.push({
      id: makeId(),
      severity,
      type: 'performance',
      sub_type: name,
      description: `${name} is ${rating} at ${value}${unit} (p75 across ${vitals.runs} runs)`,
      location: { url: vitals.url },
      context: {
        environment: { url: vitals.url },
        comparison: { expected: `<= ${expected}`, actual: `${value}${unit}` },
        source_capability: 'web-vitals',
      },
      evidence: {
        raw_data: { metric: name, value, rating, p75: true, runs: vitals.runs },
      },
    });
  }

  return defects;
}

export function mapA11yViolationsToDefects(a11y: A11yAuditResult): Defect[] {
  const impactSeverityMap: Record<string, Defect['severity']> = {
    critical: 'high',
    serious: 'medium',
    moderate: 'low',
    minor: 'low',
  };

  return a11y.violations.map((v: A11yViolation): Defect => ({
    id: makeId(),
    severity: impactSeverityMap[v.impact] || 'medium',
    type: 'accessibility',
    sub_type: v.id,
    description: v.description,
    location: {
      selector: v.selector,
      url: a11y.url,
    },
    evidence: {
      dom_snippet: v.html,
      raw_data: { helpUrl: v.helpUrl },
    },
    context: {
      environment: { url: a11y.url },
      comparison: { expected: 'Accessible element', actual: v.description },
      source_capability: 'accessibility-audit',
    },
  }));
}

export function mapConsoleErrorsToDefects(report: ConsoleErrorsReport): Defect[] {
  const defects: Defect[] = [];

  for (const entry of report.errors) {
    const severity: Defect['severity'] = entry.type === 'error' ? 'critical' : 'medium';
    defects.push({
      id: makeId(),
      severity,
      type: 'console_error',
      sub_type: entry.type,
      description: `[${entry.type.toUpperCase()}] ${entry.message}`,
      location: {
        file_path: entry.source,
        line: entry.line,
        column: entry.column,
        url: report.url,
      },
      context: {
        environment: { url: report.url },
        comparison: { expected: 'No console errors', actual: entry.message },
        source_capability: 'console-errors',
      },
    });
  }

  return defects;
}

export function mapResponsiveImagesToDefects(report: ResponsiveImageReport): Defect[] {
  const typeSeverity: Record<string, Defect['severity']> = {
    missing_srcset: 'medium',
    size_mismatch: 'low',
    layout_shift: 'medium',
  };

  return report.issues.map((issue: ResponsiveImageIssue): Defect => ({
    id: makeId(),
    severity: typeSeverity[issue.type] || 'low',
    type: 'layout_shift',
    sub_type: issue.type,
    description: issue.description,
    location: {
      selector: issue.selector,
      url: report.url,
    },
    context: {
      environment: { url: report.url },
      comparison: {
        expected: 'Properly sized responsive image',
        actual: `${issue.selector}: ${issue.description}`,
      },
      source_capability: 'responsive-images',
    },
    evidence: {
      raw_data: { current_width: issue.current_width, natural_width: issue.natural_width },
    },
  }));
}

export function mapAllCapabilityResults(results: CapabilityResultMap): Defect[] {
  const defects: Defect[] = [];

  if (results.visual_regression) {
    defects.push(...mapVisualRegressionToDefects(results.visual_regression));
  }
  if (results.layout_checks) {
    defects.push(...mapLayoutViolationsToDefects(results.layout_checks));
  }
  if (results.click_effects) {
    defects.push(...mapClickEffectToDefects(results.click_effects));
  }
  if (results.web_vitals) {
    defects.push(...mapWebVitalsToDefects(results.web_vitals));
  }
  if (results.accessibility) {
    defects.push(...mapA11yViolationsToDefects(results.accessibility));
  }
  if (results.console_errors) {
    defects.push(...mapConsoleErrorsToDefects(results.console_errors));
  }
  if (results.responsive_images) {
    defects.push(...mapResponsiveImagesToDefects(results.responsive_images));
  }

  return defects;
}