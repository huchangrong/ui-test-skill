import * as fs from 'fs';
import * as path from 'path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { ErrorCode } from '../../types/error';

export interface VisualDiffRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  diff_percentage: number;
}

export interface VisualDiffResult {
  baseline_path: string;
  current_path: string;
  diff_path: string;
  diff_regions: VisualDiffRegion[];
  total_diff_percentage: number;
  is_regression: boolean;
  diff_method: 'pixel' | 'ai_visual';
  ai_assisted: boolean;
}

class BaselineMissingError extends Error {
  code: ErrorCode;
  actions: Array<{ action: string; target: string }>;

  constructor(baselinePath: string) {
    super(`Baseline snapshot not found at: ${baselinePath}`);
    this.name = 'BaselineMissingError';
    this.code = ErrorCode.BASELINE_MISSING;
    this.actions = [
      {
        action: 'generate-baseline',
        target: baselinePath,
      },
    ];
  }
}

export async function findVisualRegression(
  currentScreenshotPath: string,
  baselineDir: string,
  outputDir: string,
  options?: { threshold?: number; aiAvailable?: boolean }
): Promise<VisualDiffResult> {
  const threshold = options?.threshold ?? 0.1;
  const aiAvailable = options?.aiAvailable ?? false;

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const screenshotBasename = path.basename(currentScreenshotPath, path.extname(currentScreenshotPath));
  const baselinePath = path.join(baselineDir, `${screenshotBasename}.png`);

  if (!fs.existsSync(baselinePath)) {
    throw new BaselineMissingError(baselinePath);
  }

  const currentBuffer = fs.readFileSync(currentScreenshotPath);
  const baselineBuffer = fs.readFileSync(baselinePath);

  const currentImg = PNG.sync.read(currentBuffer);
  const baselineImg = PNG.sync.read(baselineBuffer);

  const needsResize = currentImg.width !== baselineImg.width || currentImg.height !== baselineImg.height;

  const targetWidth = needsResize ? Math.max(currentImg.width, baselineImg.width) : currentImg.width;
  const targetHeight = needsResize ? Math.max(currentImg.height, baselineImg.height) : currentImg.height;

  const comparisonCurrent = needsResize ? resizePNG(currentImg, targetWidth, targetHeight) : currentImg;
  const comparisonBaseline = needsResize ? resizePNG(baselineImg, targetWidth, targetHeight) : baselineImg;

  const width = targetWidth;
  const height = targetHeight;
  const diffImg = new PNG({ width, height });

  const totalPixels = width * height;
  const mismatchedPixels = pixelmatch(
    comparisonBaseline.data,
    comparisonCurrent.data,
    diffImg.data,
    width,
    height,
    { threshold }
  );

  const totalDiffPercentage = (mismatchedPixels / totalPixels) * 100;

  const diffPath = path.join(outputDir, `${screenshotBasename}-diff.png`);
  fs.writeFileSync(diffPath, PNG.sync.write(diffImg));

  const diffRegions = computeDiffRegions(comparisonBaseline, comparisonCurrent, width, height);

  const diffPercentage = totalDiffPercentage;

  let diffMethod: 'pixel' | 'ai_visual' = 'pixel';
  let aiAssisted = false;

  if (diffPercentage > 5 && aiAvailable) {
    diffMethod = 'ai_visual';
    aiAssisted = true;
  }

  const isRegression = diffPercentage > (threshold * 100);

  return {
    baseline_path: baselinePath,
    current_path: currentScreenshotPath,
    diff_path: diffPath,
    diff_regions: diffRegions,
    total_diff_percentage: Math.round(diffPercentage * 100) / 100,
    is_regression: diffMethod === 'pixel' ? isRegression : true,
    diff_method: diffMethod,
    ai_assisted: aiAssisted,
  };
}

function resizePNG(source: PNG, targetWidth: number, targetHeight: number): PNG {
  const result = new PNG({ width: targetWidth, height: targetHeight });
  result.data.fill(0);

  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const srcIdx = (y * source.width + x) * 4;
      const dstIdx = (y * targetWidth + x) * 4;
      result.data[dstIdx] = source.data[srcIdx];
      result.data[dstIdx + 1] = source.data[srcIdx + 1];
      result.data[dstIdx + 2] = source.data[srcIdx + 2];
      result.data[dstIdx + 3] = source.data[srcIdx + 3];
    }
  }

  return result;
}

function computeDiffRegions(
  baselineImg: PNG,
  currentImg: PNG,
  width: number,
  height: number
): VisualDiffRegion[] {
  const regions: VisualDiffRegion[] = [];
  const gridSize = 64;

  for (let y = 0; y < height; y += gridSize) {
    for (let x = 0; x < width; x += gridSize) {
      let diffCount = 0;
      let totalCount = 0;

      const regionWidth = Math.min(gridSize, width - x);
      const regionHeight = Math.min(gridSize, height - y);

      for (let py = y; py < y + regionHeight; py++) {
        for (let px = x; px < x + regionWidth; px++) {
          const idx = (py * width + px) * 4;
          const bR = baselineImg.data[idx] || 0;
          const bG = baselineImg.data[idx + 1] || 0;
          const bB = baselineImg.data[idx + 2] || 0;
          const cR = currentImg.data[idx] || 0;
          const cG = currentImg.data[idx + 1] || 0;
          const cB = currentImg.data[idx + 2] || 0;

          const distance = Math.sqrt(
            (bR - cR) ** 2 + (bG - cG) ** 2 + (bB - cB) ** 2
          );

          if (distance > 30) {
            diffCount++;
          }
          totalCount++;
        }
      }

      if (totalCount > 0 && diffCount > 0) {
        const diffPercentage = (diffCount / totalCount) * 100;
        if (diffPercentage > 5) {
          regions.push({
            x,
            y,
            width: regionWidth,
            height: regionHeight,
            diff_percentage: Math.round(diffPercentage * 100) / 100,
          });
        }
      }
    }
  }

  return regions;
}
