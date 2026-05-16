import type { Page } from 'playwright';
import { ErrorCode, ErrorCategory } from '../../types';

export interface PersistenceDiff {
  field: string;
  before: string;
  after: string;
}

export interface PersistenceReport {
  selector: string;
  is_persistent: boolean;
  before_state: Record<string, string>;
  after_state: Record<string, string>;
  diff: PersistenceDiff[];
}

export async function testPersistence(
  page: Page,
  selector: string,
  options?: { writeAction?: string; verifySelector?: string }
): Promise<PersistenceReport> {
  const verifySelector = options?.verifySelector ?? selector;

  const beforeState = await captureState(page, verifySelector);

  try {
    await page.click(selector, { timeout: 5000 });
  } catch {
    const err: any = new Error('Page is read-only or element cannot be interacted with');
    err.code = ErrorCode.NOT_APPLICABLE;
    err.category = ErrorCategory.NON_BLOCKING;
    return {
      selector,
      is_persistent: false,
      before_state: beforeState,
      after_state: beforeState,
      diff: [],
    };
  }

  await page.waitForTimeout(500);

  const afterClickState = await captureState(page, verifySelector);

  const hasChange = Object.keys(beforeState).some((key) => beforeState[key] !== afterClickState[key]);
  if (!hasChange) {
    return {
      selector,
      is_persistent: true,
      before_state: beforeState,
      after_state: beforeState,
      diff: [],
    };
  }

  await page.reload({ waitUntil: 'networkidle' });

  const afterReloadState = await captureState(page, verifySelector);

  const diff: PersistenceDiff[] = [];
  const allKeys = new Set([...Object.keys(beforeState), ...Object.keys(afterReloadState)]);

  for (const key of allKeys) {
    const before = beforeState[key] ?? '';
    const after = afterReloadState[key] ?? '';
    if (before !== after) {
      diff.push({ field: key, before, after });
    }
  }

  const isPersistent = diff.length === 0 && Object.keys(afterClickState).some(
    (key) => afterClickState[key] !== beforeState[key]
  );

  return {
    selector,
    is_persistent: isPersistent,
    before_state: beforeState,
    after_state: afterReloadState,
    diff,
  };
}

async function captureState(page: Page, selector: string): Promise<Record<string, string>> {
  const elementState = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { element_exists: 'false' };

    const htmlEl = el as HTMLElement;
    const state: Record<string, string> = { element_exists: 'true' };

    if (htmlEl instanceof HTMLInputElement || htmlEl instanceof HTMLTextAreaElement || htmlEl instanceof HTMLSelectElement) {
      state.value = htmlEl.value;
      state.checked = String((htmlEl as HTMLInputElement).checked ?? false);
    }

    state.textContent = (htmlEl.textContent ?? '').trim().substring(0, 200);
    state.className = htmlEl.className ?? '';
    state.disabled = String(htmlEl.hasAttribute('disabled'));

    const rect = htmlEl.getBoundingClientRect();
    state.visible = String(rect.width > 0 && rect.height > 0);

    return state;
  }, selector);

  const storageState = await page.evaluate(() => {
    const ls: Record<string, string> = {};
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)!;
      ls[`localStorage.${key}`] = window.localStorage.getItem(key)!;
    }
    return ls;
  });

  return { ...elementState, ...storageState };
}
