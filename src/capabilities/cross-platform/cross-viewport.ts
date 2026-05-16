import type { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';

export interface ViewportResult {
  viewport: { name: string; width: number; height: number };
  screenshot_path: string;
  diff_from_desktop?: number;
}

export interface CrossViewportResult {
  url: string;
  results: ViewportResult[];
  timestamp: string;
}

async function pixelMatch(
  img1: Buffer,
  img2: Buffer,
  width: number,
  height: number
): Promise<number> {
  if (img1.length !== img2.length) return 1;
  let diffPixels = 0;
  const totalPixels = width * height;
  for (let i = 0; i < img1.length; i += 4) {
    const rDiff = Math.abs(img1[i] - img2[i]);
    const gDiff = Math.abs(img1[i + 1] - img2[i + 1]);
    const bDiff = Math.abs(img1[i + 2] - img2[i + 2]);
    if (rDiff > 32 || gDiff > 32 || bDiff > 32) {
      diffPixels++;
    }
  }
  return diffPixels / totalPixels;
}

export async function crossViewportCheck(
  page: Page,
  viewports: Array<{ name: string; width: number; height: number }>,
  screenshotDir: string
): Promise<CrossViewportResult> {
  const url = page.url();
  const results: ViewportResult[] = [];

  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const desktopViewport = viewports.find(
    (v) => v.width >= 1024
  ) || viewports[0];

  await page.setViewportSize({ width: desktopViewport.width, height: desktopViewport.height });
  await page.reload({ waitUntil: 'networkidle' });
  const desktopScreenshotPath = path.join(screenshotDir, `desktop-${desktopViewport.name}.png`);
  await page.screenshot({ path: desktopScreenshotPath, fullPage: true });

  let desktopBuffer: Buffer | null = null;
  try {
    desktopBuffer = fs.readFileSync(desktopScreenshotPath);
  } catch {}

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.reload({ waitUntil: 'networkidle' });

    const screenshotPath = path.join(screenshotDir, `${viewport.name}-${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const entry: ViewportResult = {
      viewport: { name: viewport.name, width: viewport.width, height: viewport.height },
      screenshot_path: screenshotPath,
    };

    if (desktopBuffer && viewport.name !== desktopViewport.name) {
      try {
        const currentBuffer = fs.readFileSync(screenshotPath);
        const diff = await pixelMatch(desktopBuffer, currentBuffer, viewport.width, viewport.height);
        entry.diff_from_desktop = Math.round(diff * 10000) / 10000;
      } catch {}
    }

    results.push(entry);
  }

  return {
    url,
    results,
    timestamp: new Date().toISOString(),
  };
}
