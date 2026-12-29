import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { requestLink } from '../../src/lib/auth/links';

async function layout(page: Page) {
  if (process.env.CAPTURE_DIR) {
    const screen = new URL(page.url()).pathname === '/' ? 'home' : 'workspace';
    const theme = await page.evaluate(() =>
      matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    );
    await page.screenshot({
      path: process.env.CAPTURE_DIR + '/' + screen + '-' + page.viewportSize()?.width + '-' + theme + '.jpg',
      quality: 85,
    });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.AXE_PATH) {
    await page.addScriptTag({ path: process.env.AXE_PATH });
    const issues = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: { run(options: object): Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> };
        }
      ).axe;
      return (await axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => [
        v.id,
        v.nodes.map((n) => n.target),
      ]);
    });
    expect(issues).toEqual([]);
  }
}

for (const width of [390, 1440])
  for (const colorScheme of ['dark', 'light'] as const) {
    test('monitor ' + width + ' ' + colorScheme, async ({ page, baseURL, request, context }) => {
      test.skip(
        !process.env.DATABASE_URL || !['localhost', '127.0.0.1'].includes(new URL(baseURL!).hostname),
        'Requires isolated local Postgres',
      );
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto('/');
      await layout(page);
      const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
      for (const [action, status] of [
        ['Simulate Late', 'Late'],
        ['Trigger Fail', 'Down'],
        ['Send Ping', 'Up'],
      ]) {
        await click(action);
        await expect(page.getByRole('status')).toHaveText(status);
        await expect(page.locator('pre')).toContainText(status.toLowerCase());
      }
      expect((await request.get('/api/checks')).status()).toBe(401);
      expect((await request.get('/api/ping/example-unknown')).status()).toBe(404);
      const sql = postgres(process.env.DATABASE_URL!);
      try {
        const db = drizzle(sql);
        const id = randomUUID();
        const token = await requestLink(db, id + '@example.invalid', id);
        await page.goto('/login#' + token);
        await click('Continue to workspace');
        await expect(page).toHaveURL(/\/app$/);
      } finally {
        await sql.end();
      }
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      if (process.env.CRON_EVAL_SECRET) {
        const result = await request.post('/api/checks/evaluate', {
          headers: { Authorization: 'Bearer ' + process.env.CRON_EVAL_SECRET },
        });
        expect(result.status()).toBe(200);
      }
      await click('New check');
      await page.getByLabel('Check name').fill('Backup & sync');
      await click('Create check');
      await expect(page.getByText('New', { exact: true })).toBeVisible();
      const [check] = await (await context.request.get('/api/checks')).json();
      const path = '/api/ping/' + check.token;
      await click('Copy curl');
      await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('curl -fsS -m 10 ' + baseURL + path);
      expect((await request.get('/api/ping/' + check.badgeToken)).status()).toBe(404);
      expect(
        await (await request.post(path, { data: { note: 'snapshot saved', durationMs: 42 } })).json(),
      ).toMatchObject({ ok: true, status: 'up' });
      const badge = await request.get('/api/badge/' + check.token + '.svg');
      expect(badge.headers()['content-type']).toContain('image/svg+xml');
      expect(badge.headers()['cache-control']).toContain('no-store');
      expect(await badge.text()).toContain('Backup &amp; sync');
      await page.reload();
      await click('History');
      await expect(page.getByText('snapshot saved')).toBeVisible();
      await layout(page);
      await click('Copy badge URL');
      await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        baseURL + '/api/badge/' + check.badgeToken + '.svg',
      );
      await click('Edit');
      await page.getByLabel('Check name').fill('Archive');
      await click('Save changes');
      await expect(page.getByText('Archive', { exact: true })).toBeVisible();
      await click('Pause');
      await expect(page.getByText('Paused', { exact: true })).toBeVisible();
      expect((await (await request.get(path)).json()).status).toBe('paused');
      await click('Resume');
      await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
      expect((await (await request.get(path + '/fail')).json()).status).toBe('down');
      expect((await (await request.post(path + '/fail')).json()).status).toBe('down');
      expect((await (await request.get(path)).json()).status).toBe('up');
      await click('Delete');
      await click('Confirm delete');
      await expect(page.getByText('Archive', { exact: true })).toHaveCount(0);
      expect((await request.get(path)).status()).toBe(404);
    });
  }
