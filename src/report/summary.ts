import { UIHealthReport, Defect } from '../types/report';
import { ReportGenerator, createReportGenerator } from './generator';

export function generateSummary(report: UIHealthReport): string {
  const generator = new ReportGenerator('./output');
  return generator.generateExecutiveSummary(report);
}

export function generateDetailedMarkdown(report: UIHealthReport): string {
  const generator = new ReportGenerator('./output');
  return generator.generateDetailedMarkdown(report);
}

export function generateAnalysisReport(defects: Defect[]): string {
  const generator = new ReportGenerator('./output');
  return generator.generateAnalysisReport(defects);
}

export function generateSolutionReport(defects: Defect[]): string {
  const generator = new ReportGenerator('./output');
  return generator.generateSolutionReport(defects);
}

export { ReportGenerator, createReportGenerator };
