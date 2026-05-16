import { v4 as uuidv4 } from 'uuid';
import type { Defect, Action } from '../types';

const DEFECT_FIX_SUGGESTIONS: Record<string, Record<string, string>> = {
  critical: {
    layout_shift: 'Review and fix layout positioning; check CSS flexbox/grid rules',
    occlusion: 'Adjust z-index stacking order; ensure interactive elements are not covered',
    overlap: 'Resolve element overlap; review positioning and spacing rules',
    overflow: 'Fix container overflow; add overflow handling or constrain content width',
    interaction_error: 'Debug click handler; check for JavaScript errors preventing execution',
    no_response: 'Verify event listeners are attached; check for async blocking or dead event handlers',
    unexpected_change: 'Investigate unintended DOM mutations after click; check for side effects',
    console_error: 'Investigate and resolve console errors immediately',
    accessibility: 'Fix critical accessibility violations (WCAG A level)',
    visual_regression: 'Update baseline or fix visual regression',
    performance: 'Optimize critical rendering path; reduce blocking resources',
    'pixel_diff': 'Review visual regression regions; compare baseline and current screenshots',
    'ai_visual_diff': 'AI-detected visual differences require manual review',
    LCP: 'Optimize Largest Contentful Paint: reduce server response time, eliminate render-blocking resources',
    CLS: 'Fix Cumulative Layout Shift: add explicit dimensions to images and embeds, avoid dynamic content injection above fold',
    FID: 'Improve First Input Delay: reduce JavaScript execution time, break up long tasks',
  },
  high: {
    layout_shift: 'Stabilize element positioning; add explicit dimensions',
    occlusion: 'Review z-index stacking context; check for overlapping fixed/absolute elements',
    overlap: 'Add proper spacing or z-index to resolve element overlaps',
    overflow: 'Add overflow handling or constrain content to container bounds',
    no_response: 'Add timeout feedback; check for missing loading states',
    unexpected_change: 'Add explicit state guards; review event handler side effects',
    console_error: 'Address console warnings and errors',
    accessibility: 'Resolve high-priority accessibility issues (WCAG AA level)',
    visual_regression: 'Review and update visual baselines',
    performance: 'Optimize resource loading and rendering',
    'pixel_diff': 'Compare visual regression diff regions and update baselines if intentional',
    LCP: 'Preload critical resources, optimize images, reduce server response time',
    FCP: 'Inline critical CSS, defer non-essential JavaScript',
    TTFB: 'Optimize server response time; consider CDN caching',
    INP: 'Break up long tasks; use requestIdleCallback for non-critical work',
  },
  medium: {
    layout_shift: 'Consider adding CSS containment for unstable elements',
    missing_srcset: 'Add srcset attribute to images for responsive delivery',
    layout_shift_risk: 'Add explicit width/height attributes to prevent layout shift',
    size_mismatch: 'Optimize image sizes to match displayed dimensions',
    degraded_observation: 'Review click observations for intermittent issues',
    console_error: 'Log and track recurring warnings',
    accessibility: 'Plan accessibility improvements',
    visual_regression: 'Monitor visual changes for trends',
    performance: 'Consider lazy loading and code splitting',
    'pixel_diff': 'Monitor minor visual differences for trend analysis',
    CLS: 'Set explicit dimensions on dynamic content containers',
    FID: 'Consider code splitting to reduce initial JavaScript payload',
    TTFB: 'Review backend performance and caching strategy',
  },
  low: {
    layout_shift: 'Document minor layout inconsistencies',
    missing_srcset: 'Consider adding srcset for better responsive image delivery',
    console_error: 'Review informational console messages',
    accessibility: 'Track minor accessibility improvements',
    visual_regression: 'Note minor visual differences',
    performance: 'Consider micro-optimizations',
    'pixel_diff': 'Record minor pixel differences for future reference',
  },
};

const DEFECT_CONFIDENCE: Record<string, number> = {
  visual_regression: 0.95,
  'pixel_diff': 0.95,
  'ai_visual_diff': 0.7,
  layout_shift: 0.9,
  occlusion: 0.85,
  overlap: 0.85,
  overflow: 0.9,
  interaction: 0.8,
  interaction_error: 0.75,
  no_response: 0.8,
  unexpected_change: 0.7,
  degraded_observation: 0.6,
  console_error: 0.85,
  performance: 0.8,
  LCP: 0.85,
  FCP: 0.85,
  CLS: 0.85,
  TTFB: 0.8,
  FID: 0.8,
  INP: 0.8,
  accessibility: 0.75,
  missing_srcset: 0.9,
  size_mismatch: 0.7,
  layout_shift_risk: 0.6,
};

export function generateActions(defects: Defect[]): Action[] {
  return defects.map((defect) => {
    const confidence = DEFECT_CONFIDENCE[defect.sub_type || ''] ?? DEFECT_CONFIDENCE[defect.type] ?? 0.5;
    const suggestedFix =
      DEFECT_FIX_SUGGESTIONS[defect.severity]?.[defect.sub_type || ''] ||
      DEFECT_FIX_SUGGESTIONS[defect.severity]?.[defect.type] ||
      `Investigate and resolve ${defect.sub_type || defect.type} issue`;

    const isAutoFixable = confidence > 0.9 && !!suggestedFix;

    const locationHint = defect.location?.selector
      ? ` at ${defect.location.selector}`
      : defect.location?.file_path
        ? ` in ${defect.location.file_path}${defect.location.line ? `:${defect.location.line}` : ''}`
        : defect.location?.url
          ? ` on ${defect.location.url}`
          : '';

    return {
      id: `action-${uuidv4().slice(0, 8)}`,
      type: isAutoFixable ? 'auto_fixable' as const : 'needs_human' as const,
      description: `Fix ${defect.severity} ${defect.sub_type || defect.type}${locationHint}: ${defect.description}`,
      suggested_fix: suggestedFix,
      confidence,
      auto_apply: false,
      related_defects: [defect.id],
    };
  });
}