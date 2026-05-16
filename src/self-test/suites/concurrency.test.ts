import { chromium, Browser, BrowserContext, Page } from 'playwright';

describe('Concurrency - Parallel Browser Instances', () => {
  describe('parallel browser instances', () => {
    it('should launch multiple browser instances', async () => {
      const browsers: Browser[] = [];

      try {
        for (let i = 0; i < 3; i++) {
          const browser = await chromium.launch({ headless: true });
          browsers.push(browser);
        }

        expect(browsers.length).toBe(3);

        for (const browser of browsers) {
          expect(browser.isConnected()).toBe(true);
        }
      } finally {
        for (const browser of browsers) {
          await browser.close();
        }
      }
    }, 60000);

    it('should create independent contexts per browser', async () => {
      const browser = await chromium.launch({ headless: true });
      const contexts: BrowserContext[] = [];

      try {
        for (let i = 0; i < 3; i++) {
          const context = await browser.newContext();
          contexts.push(context);
        }

        expect(contexts.length).toBe(3);
      } finally {
        for (const context of contexts) {
          await context.close();
        }
        await browser.close();
      }
    });

    it('should create independent pages per context', async () => {
      const browser = await chromium.launch({ headless: true });
      const context = await browser.newContext();
      const pages: Page[] = [];

      try {
        for (let i = 0; i < 3; i++) {
          const page = await context.newPage();
          pages.push(page);
        }

        expect(pages.length).toBe(3);
      } finally {
        await context.close();
        await browser.close();
      }
    });
  });

  describe('data isolation between instances', () => {
    it('should isolate localStorage between contexts', async () => {
      const browser = await chromium.launch({ headless: true });
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();

      try {
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        const html = '<html><head></head><body></body></html>';
        await page1.route('http://localhost/localstorage-test', (route) =>
          route.fulfill({ body: html, contentType: 'text/html' })
        );
        await page2.route('http://localhost/localstorage-test', (route) =>
          route.fulfill({ body: html, contentType: 'text/html' })
        );

        await page1.goto('http://localhost/localstorage-test');
        await page2.goto('http://localhost/localstorage-test');

        await page1.evaluate(() => {
          localStorage.setItem('key', 'value1');
        });

        await page2.evaluate(() => {
          localStorage.setItem('key', 'value2');
        });

        const value1 = await page1.evaluate(() => localStorage.getItem('key'));
        const value2 = await page2.evaluate(() => localStorage.getItem('key'));

        expect(value1).toBe('value1');
        expect(value2).toBe('value2');
      } finally {
        await context1.close();
        await context2.close();
        await browser.close();
      }
    });

    it('should isolate cookies between contexts', async () => {
      const browser = await chromium.launch({ headless: true });
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();

      try {
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        await page1.goto('data:text/html,<html></html>');
        await page2.goto('data:text/html,<html></html>');

        await context1.addCookies([{ name: 'session', value: 'ctx1', domain: 'localhost', path: '/' }]);
        await context2.addCookies([{ name: 'session', value: 'ctx2', domain: 'localhost', path: '/' }]);

        const cookies1 = await context1.cookies();
        const cookies2 = await context2.cookies();

        expect(cookies1.find((c) => c.name === 'session')?.value).toBe('ctx1');
        expect(cookies2.find((c) => c.name === 'session')?.value).toBe('ctx2');
      } finally {
        await context1.close();
        await context2.close();
        await browser.close();
      }
    });
  });

  describe('no data race', () => {
    it('should handle concurrent page operations without race conditions', async () => {
      const browser = await chromium.launch({ headless: true });
      const contexts: BrowserContext[] = [];
      const pages: Page[] = [];

      try {
        for (let i = 0; i < 3; i++) {
          const context = await browser.newContext();
          const page = await context.newPage();
          contexts.push(context);
          pages.push(page);
        }

        const results = await Promise.all(
          pages.map(async (page, index) => {
            await page.goto('data:text/html,<html></html>');
            await page.evaluate((val) => {
              document.title = `Page ${val}`;
            }, index);
            return page.title();
          })
        );

        expect(results[0]).toBe('Page 0');
        expect(results[1]).toBe('Page 1');
        expect(results[2]).toBe('Page 2');
      } finally {
        for (const context of contexts) {
          await context.close();
        }
        await browser.close();
      }
    });

    it('should handle concurrent evaluate calls on same page', async () => {
      const browser = await chromium.launch({ headless: true });
      const context = await browser.newContext();
      const page = await context.newPage();

      try {
        await page.goto('data:text/html,<html></html>');

        const values = await Promise.all([
          page.evaluate(() => 1 + 1),
          page.evaluate(() => 2 + 2),
          page.evaluate(() => 3 + 3),
        ]);

        expect(values).toEqual([2, 4, 6]);
      } finally {
        await context.close();
        await browser.close();
      }
    });

    it('should not interfere between parallel context operations', async () => {
      const browser = await chromium.launch({ headless: true });
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();

      try {
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        await page1.goto('data:text/html,<html></html>');
        await page2.goto('data:text/html,<html></html>');

        const [result1, result2] = await Promise.all([
          page1.evaluate(() => {
            document.title = 'Context1';
            return document.title;
          }),
          page2.evaluate(() => {
            document.title = 'Context2';
            return document.title;
          }),
        ]);

        expect(result1).toBe('Context1');
        expect(result2).toBe('Context2');
      } finally {
        await context1.close();
        await context2.close();
        await browser.close();
      }
    });
  });
});
