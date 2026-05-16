export enum SelectorType {
  DATA_TESTID = 'DATA_TESTID',
  ROLE = 'ROLE',
  TEXT = 'TEXT',
  CSS = 'CSS',
}

export interface ElementInfo {
  tag: string;
  text?: string;
  attributes?: Record<string, string>;
}

export interface SelectorCandidate {
  type: SelectorType;
  value: string;
  confidence: number;
  element_info?: ElementInfo;
}

export interface SelectorResult {
  selector: string;
  type: SelectorType;
  confidence: number;
  healed?: boolean;
  healing_method?: string;
}
