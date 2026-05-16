export interface SemanticConstraints {
  role?: string;
  label_pattern?: string;
  interaction_type?: 'click' | 'input' | 'select' | 'navigation';
}

export interface HealingConstraints {
  must_be_within?: string;
  must_match_position?: { x: number; y: number; tolerance?: number };
  must_contain_text?: string;
  must_have_attributes?: Record<string, string>;
  must_not_match?: string[];
  fallback_chain?: string[];
  semantic_constraints?: SemanticConstraints;
}

export interface BusinessContext {
  user_role?: string;
  feature_area?: string;
  criticality?: 'critical' | 'high' | 'medium' | 'low';
}

export interface Intent {
  description: string;
  scope?: string;
  positional_hint?: string;
  expected_outcome?: string;
  business_context?: BusinessContext;
}
