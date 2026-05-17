import type { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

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

async function computePixelDiff(
  img1Path: string,
  img2Path: string
): Promise<number> {
  try {
    const buf1 = fs.readFileSync(img1Path);
    const buf2 = fs.readFileSync(img2Path);
    const png1 = PNG.sync.read(buf1);
    const png2 = PNG.sync.read(buf2);

    const width = Math.max(png1.width, png2.width);
    const height = Math.max(png1.height, png2.height);

    const totalPixels = width * height;
    if (totalPixels === 0) return 0;

    const diffImg = new PNG({ width, height });
    const mismatched = pixelmatch(png1.data, png2.data, diffImg.data, width, height, {
      threshold: 0.1,
    });
    return mismatched / totalPixels;
  } catch {
    return 1;
  }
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
  try {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 8000 });
  } catch {
    await page.waitForTimeout(1000);
  }
  const desktopScreenshotPath = path.join(screenshotDir, `desktop-${desktopViewport.name}.png`);
  await page.screenshot({ path: desktopScreenshotPath, fullPage: true });

  let desktopBuffer: Buffer | null = null;
  try {
    desktopBuffer = fs.readFileSync(desktopScreenshotPath);
  } catch {}

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    try {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 8000 });
    } catch {
      await page.waitForTimeout(1000);
    }

    const screenshotPath = path.join(screenshotDir, `${viewport.name}-${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const entry: ViewportResult = {
      viewport: { name: viewport.name, width: viewport.width, height: viewport.height },
      screenshot_path: screenshotPath,
    };

    if (desktopBuffer && viewport.name !== desktopViewport.name) {
      try {
        const diff = await computePixelDiff(desktopScreenshotPath, screenshotPath);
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
