export interface DefectLocation {
  file_path?: string;
  line?: number;
  column?: number;
  function_name?: string;
  selector?: string;
  dom_path?: string;
  url?: string;
}

export interface DefectEvidence {
  screenshot_before?: string;
  screenshot_after?: string;
  diff_image?: string;
  dom_snippet?: string;
  raw_data?: Record<string, unknown>;
}

export interface DefectContext {
  environment?: {
    browser?: string;
    viewport?: string;
    url?: string;
    device?: string;
  };
  input_parameters?: Record<string, unknown>;
  comparison?: {
    expected?: string;
    actual?: string;
  };
  test_case?: string;
  source_capability?: string;
}

export interface TestCaseInfo {
  name: string;
  description?: string;
  category: 'layout' | 'interaction' | 'performance' | 'accessibility' | 'visual' | 'other';
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  tags?: string[];
}

export interface ExecutionResult {
  status: 'passed' | 'failed' | 'skipped' | 'error';
  duration_ms: number;
  retry_count?: number;
  error_message?: string;
  error_stack?: string;
  assertion_details?: {
    expected: string;
    actual: string;
    operator: string;
  };
}

export interface DefectAnalysis {
  possible_causes: string[];
  root_cause?: string;
  confidence: number;
  ai_generated?: boolean;
}

export interface DefectSolution {
  description: string;
  steps: string[];
  code_example?: string;
  references?: string[];
  difficulty: 'easy' | 'medium' | 'hard';
  estimated_time?: string;
}

export interface Defect {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  type: string;
  sub_type?: string;
  description: string;
  test_case?: TestCaseInfo;
  execution?: ExecutionResult;
  analysis?: DefectAnalysis;
  solution?: DefectSolution;
  location?: DefectLocation;
  evidence?: DefectEvidence;
  context?: DefectContext;
  ai_assisted?: boolean;
}

export interface Action {
  id: string;
  type: 'auto_fixable' | 'needs_human';
  description: string;
  suggested_fix?: string;
  confidence?: number;
  auto_apply?: boolean;
  related_defects?: string[];
}

export interface Environment {
  name?: string;
  base_url?: string;
  browser?: string;
  viewport?: string;
}

export interface Telemetry {
  phases?: Record<string, number>;
  ai_usage?: Record<string, number>;
  selector_stats?: Record<string, number>;
  memory_peak_mb?: number;
}

export interface PageTestResult {
  url: string;
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  duration_ms: number;
  defects: Defect[];
  metrics?: Record<string, number>;
  screenshots: string[];
}

export interface UIHealthReport {
  run_id: string;
  timestamp: number;
  status: 'OK' | 'WARNING' | 'ERROR';
  health_score: number;
  environment?: Environment;
  defects?: Defect[];
  actions?: Action[];
  metrics?: Record<string, number>;
  telemetry?: Telemetry;
  degradation_level?: number;
  pages?: PageTestResult[];
  summary?: {
    total_pages: number;
    passed_pages: number;
    failed_pages: number;
    total_defects: number;
    critical_defects: number;
    high_defects: number;
    medium_defects: number;
    low_defects: number;
  };
}
