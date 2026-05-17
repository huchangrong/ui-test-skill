import { AIDecisionMatrix } from './decision-matrix';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

export interface VisualAnalysisResult {
  is_real_defect: boolean;
  confidence: number;
  description: string;
  suggested_action: string;
}

export class VisualAnalyzer {
  private ollamaBaseUrl: string;
  private requestTimeoutMs: number;

  constructor(private decisionMatrix: AIDecisionMatrix, aiEndpoints?: { ollama_base_url?: string; request_timeout_ms?: number }) {
    this.ollamaBaseUrl = aiEndpoints?.ollama_base_url || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    this.requestTimeoutMs = aiEndpoints?.request_timeout_ms || 30000;
  }

  async analyzeLayoutDiff(
    beforeScreenshot: Buffer,
    afterScreenshot: Buffer,
    diffPercentage: number
  ): Promise<VisualAnalysisResult> {
    const decision = this.decisionMatrix.decideLayoutDiff(
      diffPercentage,
      this.decisionMatrix.isNetworkAuthorized()
    );

    if (decision.should_use_ai && decision.method === 'ai_visual') {
      return this.analyzeWithAI(beforeScreenshot, afterScreenshot, diffPercentage);
    }

    return this.analyzeWithRules(diffPercentage);
  }

  async analyzeClickEffect(
    beforeScreenshot: Buffer,
    afterScreenshot: Buffer
  ): Promise<VisualAnalysisResult> {
    const diffPercentage = await this.estimatePixelDiff(beforeScreenshot, afterScreenshot);

    if (diffPercentage < 1) {
      return {
        is_real_defect: false,
        confidence: 0.9,
        description: 'No significant visual change detected after click',
        suggested_action: 'verify_element_responsiveness',
      };
    }

    if (diffPercentage > 20) {
      return {
        is_real_defect: true,
        confidence: 0.8,
        description: 'Major visual change detected, likely a page navigation or defect',
        suggested_action: 'manual_review',
      };
    }

    const decision = this.decisionMatrix.decideLayoutDiff(
      diffPercentage,
      this.decisionMatrix.isNetworkAuthorized()
    );

    if (decision.should_use_ai && decision.method === 'ai_visual') {
      return this.analyzeWithAI(beforeScreenshot, afterScreenshot, diffPercentage);
    }

    return {
      is_real_defect: diffPercentage > 5,
      confidence: 0.6,
      description: `Moderate visual change (${diffPercentage.toFixed(2)}%), rule-based assessment`,
      suggested_action: diffPercentage > 5 ? 'manual_review' : 'accept_change',
    };
  }

  private async analyzeWithAI(
    beforeScreenshot: Buffer,
    afterScreenshot: Buffer,
    diffPercentage: number
  ): Promise<VisualAnalysisResult> {
    try {
      const payload = {
        before: beforeScreenshot.toString('base64'),
        after: afterScreenshot.toString('base64'),
        diff_percentage: diffPercentage,
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.requestTimeoutMs);
      const response = await fetch(`${this.ollamaBaseUrl}/api/visual-analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        return this.analyzeWithRules(diffPercentage);
      }

      const result = await response.json() as VisualAnalysisResult;
      return result;
    } catch {
      return this.analyzeWithRules(diffPercentage);
    }
  }

  private analyzeWithRules(diffPercentage: number): VisualAnalysisResult {
    if (diffPercentage < 2) {
      return {
        is_real_defect: false,
        confidence: 0.95,
        description: 'Diff below 2% threshold, pixel comparison passed',
        suggested_action: 'accept',
      };
    }

    if (diffPercentage > 5) {
      return {
        is_real_defect: true,
        confidence: 0.7,
        description: 'Diff exceeds 5% threshold, likely a real defect',
        suggested_action: 'manual_review',
      };
    }

    return {
      is_real_defect: false,
      confidence: 0.5,
      description: 'Borderline diff (2-5%), inconclusive without AI',
      suggested_action: 'flag_for_review',
    };
  }

  private async estimatePixelDiff(before: Buffer, after: Buffer): Promise<number> {
    if (before.length === 0 || after.length === 0) {
      return 100;
    }

    try {
      const beforeImg = PNG.sync.read(before);
      const afterImg = PNG.sync.read(after);

      const width = Math.max(beforeImg.width, afterImg.width);
      const height = Math.max(beforeImg.height, afterImg.height);

      if (beforeImg.width !== afterImg.width || beforeImg.height !== afterImg.height) {
        const sizeDiff = Math.abs(before.length - after.length) / Math.max(before.length, after.length);
        return Math.min(sizeDiff * 100 + 10, 100);
      }

      const totalPixels = width * height;
      const diffImg = new PNG({ width, height });
      const mismatchedPixels = pixelmatch(
        beforeImg.data,
        afterImg.data,
        diffImg.data,
        width,
        height,
        { threshold: 0.1 }
      );

      return (mismatchedPixels / totalPixels) * 100;
    } catch {
      const sizeDiff = Math.abs(before.length - after.length) / Math.max(before.length, after.length);
      return sizeDiff * 100;
    }
  }
}
