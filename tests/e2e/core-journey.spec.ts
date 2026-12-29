import { expect, test } from '@playwright/test';
import { expectAccessible, expectHouseTypeface } from './a11y';

test('pricing, protected workspace and sign-in', async ({ page, request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: 'ok', commit: expect.stringMatching(/\S/) });
  await page.goto('/');
  await expectHouseTypeface(page);
  await expectAccessible(page, 'home');
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const copy = page.getByRole('button', { name: 'Copy', exact: true });
  expect(await copy.evaluate(button => {
    const label = document.createRange();
    label.selectNodeContents(button);
    return label.getClientRects().length;
  }), 'Keep the simulator copy label on one line').toBe(1);
  if (desktop) await page.setViewportSize(desktop);
  await page.getByRole('link', { name: 'Start free' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expectAccessible(page, 'login');
  await page.goto('/login#' + 'example-link'.padEnd(43, 'x'));
  await expect(page.getByRole('button', { name: 'Continue to workspace' })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
