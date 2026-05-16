import { UIHealthReport } from '../types/report';
import { ReportGenerator, createReportGenerator } from './generator';

export function generateHTMLReport(report: UIHealthReport, outputDir: string): string {
  const generator = new ReportGenerator(outputDir);
  return generator.generateHTML(report);
}

export function generateInteractiveHTML(report: UIHealthReport): string {
  const generator = new ReportGenerator('./output');
  return generator.generateHTMLContent(report);
}

export { ReportGenerator, createReportGenerator };
