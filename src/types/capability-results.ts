import type { VisualDiffResult } from '../capabilities/layout/visual-regression';
import type { LayoutCheckResult } from '../capabilities/layout/check-layout';
import type { ClickEffectReport } from './click-effect';
import type { VitalsAggregated } from '../capabilities/performance/web-vitals';
import type { A11yAuditResult } from '../capabilities/accessibility/a11y-audit';
import type { ConsoleErrorsReport } from '../capabilities/layout/console-errors';
import type { ResponsiveImageReport } from '../capabilities/layout/responsive-images';
import type { CrossBrowserResult } from '../capabilities/cross-platform/cross-browser';
import type { CrossViewportResult } from '../capabilities/cross-platform/cross-viewport';
import type { PreClickValidation } from './click-effect';

export interface CapabilityResultMap {
  visual_regression?: VisualDiffResult;
  layout_checks?: LayoutCheckResult[];
  click_effects?: ClickEffectReport[];
  web_vitals?: VitalsAggregated;
  accessibility?: A11yAuditResult;
  console_errors?: ConsoleErrorsReport;
  responsive_images?: ResponsiveImageReport;
  cross_browser?: CrossBrowserResult;
  cross_viewport?: CrossViewportResult;
  element_state?: PreClickValidation[];
}