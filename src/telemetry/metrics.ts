import type { Telemetry } from '../types';

export interface PhaseTiming {
  start: number;
  end: number;
  duration_ms: number;
}

export interface AIUsageMetrics {
  visual_location_calls: number;
  layout_diff_calls: number;
  assertion_calls: number;
  total_calls: number;
  budget_remaining: number;
}

export interface SelectorStats {
  total_attempts: number;
  healed_count: number;
  heal_rate: number;
  by_type: Record<string, number>;
}

export interface TelemetryData {
  run_id: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  scope?: string;
  phases: Record<string, PhaseTiming>;
  ai_usage: AIUsageMetrics;
  selector_stats: SelectorStats;
  memory_peak_mb: number;
  started_at: string;
  completed_at?: string;
}

export class TelemetryCollector {
  private data: TelemetryData;
  private phaseStarts: Map<string, number>;

  constructor(runId: string) {
    this.phaseStarts = new Map();
    this.data = {
      run_id: runId,
      status: 'RUNNING',
      phases: {},
      ai_usage: {
        visual_location_calls: 0,
        layout_diff_calls: 0,
        assertion_calls: 0,
        total_calls: 0,
        budget_remaining: 0,
      },
      selector_stats: {
        total_attempts: 0,
        healed_count: 0,
        heal_rate: 0,
        by_type: {},
      },
      memory_peak_mb: 0,
      started_at: new Date().toISOString(),
    };
  }

  startPhase(name: string): void {
    this.phaseStarts.set(name, Date.now());
  }

  endPhase(name: string): void {
    const start = this.phaseStarts.get(name);
    if (start !== undefined) {
      const end = Date.now();
      this.data.phases[name] = {
        start,
        end,
        duration_ms: end - start,
      };
      this.phaseStarts.delete(name);
    }
  }

  setStatus(status: string): void {
    this.data.status = status as TelemetryData['status'];
  }

  setScope(scope: string): void {
    this.data.scope = scope;
  }

  recordAIUsage(type: 'visual_location' | 'layout_diff' | 'assertion', budget: number): void {
    if (type === 'visual_location') {
      this.data.ai_usage.visual_location_calls++;
    } else if (type === 'layout_diff') {
      this.data.ai_usage.layout_diff_calls++;
    } else if (type === 'assertion') {
      this.data.ai_usage.assertion_calls++;
    }
    this.data.ai_usage.total_calls++;
    this.data.ai_usage.budget_remaining = budget;
  }

  recordSelectorAttempt(type: string, healed: boolean): void {
    this.data.selector_stats.total_attempts++;
    if (healed) {
      this.data.selector_stats.healed_count++;
    }
    this.data.selector_stats.heal_rate =
      this.data.selector_stats.total_attempts > 0
        ? this.data.selector_stats.healed_count / this.data.selector_stats.total_attempts
        : 0;
    this.data.selector_stats.by_type[type] = (this.data.selector_stats.by_type[type] || 0) + 1;
  }

  updateMemoryPeak(currentMb: number): void {
    if (currentMb > this.data.memory_peak_mb) {
      this.data.memory_peak_mb = currentMb;
    }
  }

  getData(): TelemetryData {
    return { ...this.data };
  }

  complete(): TelemetryData {
    this.data.completed_at = new Date().toISOString();
    return this.getData();
  }

  toJSON(): string {
    return JSON.stringify(this.data);
  }
}
