import { v4 as uuidv4 } from 'uuid';
import type { UIHealthReport, Defect, Environment, Telemetry } from '../types';
import { generateActions } from './actions';

const SEVERITY_SCORES: Record<Defect['severity'], number> = {
  critical: 25,
  high: 15,
  medium: 5,
  low: 1,
};

function calculateHealthScore(defects: Defect[]): number {
  let score = 100;

  const byType: Record<string, Defect[]> = {};
  for (const defect of defects) {
    const key = `${defect.type}:${defect.sub_type || ''}`;
    if (!byType[key]) byType[key] = [];
    byType[key].push(defect);
  }

  for (const defectsOfType of Object.values(byType)) {
    const basePenalty = SEVERITY_SCORES[defectsOfType[0].severity] || 0;
    for (let i = 0; i < defectsOfType.length; i++) {
      const decay = 1 / (1 + i * 0.8);
      score -= Math.round(basePenalty * decay);
    }
  }

  return Math.max(0, Math.min(100, score));
}

function determineStatus(score: number): 'OK' | 'WARNING' | 'ERROR' {
  if (score >= 80) return 'OK';
  if (score >= 50) return 'WARNING';
  return 'ERROR';
}

export function generateHealthReport(
  testResults: any,
  environment: any,
  telemetry: any
): UIHealthReport {
  const defects: Defect[] = testResults?.defects || [];
  const metrics: Record<string, number> = testResults?.metrics || {};
  const degradationLevel: number = testResults?.degradation_level || 0;

  const healthScore = calculateHealthScore(defects);
  const status = determineStatus(healthScore);
  const actions = generateActions(defects);

  const env: Environment = {
    name: environment?.name,
    base_url: environment?.base_url,
    browser: environment?.browser,
    viewport: environment?.viewport,
  };

  const tel: Telemetry = {
    phases: telemetry?.phases,
    ai_usage: telemetry?.ai_usage,
    selector_stats: telemetry?.selector_stats,
    memory_peak_mb: telemetry?.memory_peak_mb,
  };

  const report: UIHealthReport = {
    run_id: `run-${uuidv4().slice(0, 8)}`,
    timestamp: Date.now(),
    status,
    health_score: healthScore,
    environment: env,
    defects,
    actions,
    metrics,
    telemetry: tel,
    degradation_level: degradationLevel,
  };

  return report;
}
