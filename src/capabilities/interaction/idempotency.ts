import type { Page } from 'playwright';
import { ErrorCode, ErrorCategory } from '../../types';

export interface IdempotencyViolation {
  type: 'duplicate_request' | 'duplicate_record' | 'ui_flicker';
  count: number;
  details: string;
}

export interface IdempotencyReport {
  selector: string;
  clicks: number;
  interval_ms: number;
  expected_requests: number;
  actual_requests: number;
  is_idempotent: boolean;
  violations: IdempotencyViolation[];
}

export async function testClickIdempotency(
  page: Page,
  selector: string,
  options?: { clicks?: number; interval_ms?: number; expected_requests?: number }
): Promise<IdempotencyReport> {
  const clicks = options?.clicks ?? 3;
  const intervalMs = options?.interval_ms ?? 100;
  const expectedRequests = options?.expected_requests ?? 1;

  const violations: IdempotencyViolation[] = [];
  let actualRequests = 0;
  const domSnapshots: string[] = [];

  try {
    await page.evaluate(() => {
      (window as any).__idempotencyRequests = [];
      const origFetch = window.fetch;
      window.fetch = function (...args: any[]) {
        (window as any).__idempotencyRequests.push({ url: typeof args[0] === 'string' ? args[0] : (args[0] as Request).url, timestamp: Date.now() });
        return origFetch.apply(this, args as [URL | RequestInfo, RequestInit?]);
      };

      const origXhrOpen = XMLHttpRequest.prototype.open;
      const origXhrSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (method: string, url: string, ...rest: any[]) {
        (this as any).__url = url;
        (this as any).__method = method;
        return origXhrOpen.apply(this, [method, url, ...rest] as any);
      };
      XMLHttpRequest.prototype.send = function (...args: any[]) {
        (window as any).__idempotencyRequests.push({ url: (this as any).__url, method: (this as any).__method, timestamp: Date.now() });
        return origXhrSend.apply(this, args as [Document | XMLHttpRequestBodyInit | null | undefined]);
      };
    });
  } catch {
    return {
      selector,
      clicks,
      interval_ms: intervalMs,
      expected_requests: expectedRequests,
      actual_requests: 0,
      is_idempotent: false,
      violations: [{ type: 'duplicate_request', count: 0, details: 'Failed to setup request tracking' }],
    };
  }

  for (let i = 0; i < clicks; i++) {
    try {
      const snapshot = await page.evaluate(() => document.body?.innerHTML?.substring(0, 5000) ?? '');
      domSnapshots.push(snapshot);

      await page.click(selector, { timeout: 5000 });

      if (i < clicks - 1) {
        await page.waitForTimeout(intervalMs);
      }
    } catch {
      const err: any = new Error('Element cannot be clicked repeatedly');
      err.code = ErrorCode.NOT_APPLICABLE;
      err.category = ErrorCategory.NON_BLOCKING;
      return {
        selector,
        clicks: i + 1,
        interval_ms: intervalMs,
        expected_requests: expectedRequests,
        actual_requests: 0,
        is_idempotent: false,
        violations: [{ type: 'duplicate_request', count: 0, details: 'NOT_APPLICABLE: element cannot be clicked repeatedly' }],
      };
    }
  }

  const requestData = await page.evaluate(() => {
    return (window as any).__idempotencyRequests ?? [];
  });
  actualRequests = requestData.length;

  if (actualRequests > expectedRequests) {
    const requestCounts: Record<string, number> = {};
    for (const req of requestData) {
      const key = req.url;
      requestCounts[key] = (requestCounts[key] || 0) + 1;
    }
    for (const [url, count] of Object.entries(requestCounts)) {
      if (count > expectedRequests) {
        violations.push({
          type: 'duplicate_request',
          count: count - expectedRequests,
          details: `URL ${url} was called ${count} times, expected ${expectedRequests}`,
        });
      }
    }
  }

  const duplicateRecords = await page.evaluate(() => {
    const allText = document.body?.innerText ?? '';
    const lines = allText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
    const counts: Record<string, number> = {};
    for (const line of lines) {
      counts[line] = (counts[line] || 0) + 1;
    }
    const duplicates: Array<{ text: string; count: number }> = [];
    for (const [text, count] of Object.entries(counts)) {
      if (count > 1 && text.length > 10) {
        duplicates.push({ text: text.substring(0, 50), count });
      }
    }
    return duplicates.slice(0, 5);
  });

  if (duplicateRecords.length > 0) {
    violations.push({
      type: 'duplicate_record',
      count: duplicateRecords.length,
      details: `Found ${duplicateRecords.length} duplicate text records: ${duplicateRecords.map((d) => `"${d.text}" x${d.count}`).join(', ')}`,
    });
  }

  for (let i = 1; i < domSnapshots.length; i++) {
    if (domSnapshots[i] !== domSnapshots[i - 1]) {
      violations.push({
        type: 'ui_flicker',
        count: 1,
        details: `DOM changed between click ${i} and click ${i + 1}`,
      });
      break;
    }
  }

  return {
    selector,
    clicks,
    interval_ms: intervalMs,
    expected_requests: expectedRequests,
    actual_requests: actualRequests,
    is_idempotent: violations.length === 0,
    violations,
  };
}
