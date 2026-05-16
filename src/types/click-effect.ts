export interface HitTarget {
  status: boolean;
  actual_element?: string;
  offset_pixels?: number;
}

export interface TimingValidity {
  status: boolean;
  disabled?: boolean;
  in_transition?: boolean;
  pending_requests?: boolean;
}

export interface Accessibility {
  status: boolean;
  role?: string;
  tabindex?: number;
  aria_label?: string;
  min_touch_size_met?: boolean;
}

export interface PreClickValidation {
  hit_target: HitTarget;
  timing_validity: TimingValidity;
  accessibility: Accessibility;
}

export interface ResponseDimensions {
  url_changed: boolean;
  dom_mutations: number;
  visual_change: boolean;
  network_requests: number;
}

export interface ResponseDetection {
  status: 'RESPONDED' | 'NO_RESPONSE' | 'TIMEOUT';
  dimensions: ResponseDimensions;
  response_time_ms: number;
}

export interface ErrorSignals {
  console_errors: number;
  network_errors: number;
  visible_error_ui: boolean;
  page_crashed: boolean;
}

export interface ErrorDetection {
  status: 'CLEAN' | 'ERRORS_DETECTED' | 'PAGE_CRASHED';
  signals: ErrorSignals;
}

export interface ExpectationCheck {
  mode: 'script_assertion' | 'ai_perception' | 'none';
  result: 'PASS' | 'FAIL' | 'SKIP';
  details?: string;
}

export interface UnexpectedChanges {
  localStorage: string[];
  sessionStorage: string[];
  cookies: string[];
  windows_opened: number;
}

export interface SideEffectAnalysis {
  status: 'CLEAN' | 'UNEXPECTED_CHANGES';
  unexpected_changes?: UnexpectedChanges;
}

export interface ClickEffectReport {
  click_id: string;
  timestamp: number;
  selector: string;
  intent?: string;
  pre_click_validation?: PreClickValidation;
  response_detection?: ResponseDetection;
  error_detection?: ErrorDetection;
  expectation_check?: ExpectationCheck;
  side_effect_analysis?: SideEffectAnalysis;
  aggregate_status: 'EXPECTED_CHANGE' | 'UNEXPECTED_CHANGE' | 'NO_RESPONSE' | 'ERROR' | 'DEGRADED_OBSERVATION';
  ai_assisted?: boolean;
  degradation_level?: number;
}
