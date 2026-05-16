import type { Page, BrowserContext } from 'playwright';
import { collectWebVitals, type VitalsAggregated } from './web-vitals';

export interface NetworkProfile {
  name: string;
  download_kbps: number;
  upload_kbps: number;
  latency_ms: number;
}

export const PRESET_PROFILES: Record<string, NetworkProfile> = {
  slow_3g: {
    name: 'slow_3g',
    download_kbps: 500,
    upload_kbps: 250,
    latency_ms: 2000,
  },
  fast_3g: {
    name: 'fast_3g',
    download_kbps: 1600,
    upload_kbps: 750,
    latency_ms: 560,
  },
  edge_2g: {
    name: 'edge_2g',
    download_kbps: 240,
    upload_kbps: 120,
    latency_ms: 4200,
  },
};

export async function profileWeakNetwork(
  page: Page,
  context: BrowserContext,
  profile: NetworkProfile,
  url: string
): Promise<VitalsAggregated> {
  const cdpSession = await context.newCDPSession(page);

  await cdpSession.send('Network.enable');
  await cdpSession.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: profile.latency_ms,
    downloadThroughput: (profile.download_kbps * 1024) / 8,
    uploadThroughput: (profile.upload_kbps * 1024) / 8,
  });

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    const result = await collectWebVitals(page, 3);
    result.network_profile = profile.name;
    return result;
  } finally {
    await cdpSession.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await cdpSession.detach();
  }
}
