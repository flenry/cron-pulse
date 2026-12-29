import { expect, it } from 'vitest';
import { computeStatus } from '@/lib/status';
import { webhookTarget } from '@/lib/alerts';
import { POST } from '@/app/api/checks/evaluate/route';

it('includes the due and grace boundaries without overriding terminal states', () => {
  const check = { status: 'up' as const, nextDueAt: new Date(1000), graceSeconds: 1 };
  expect([1000, 1001, 2000, 2001].map((t) => computeStatus(check, new Date(t)))).toEqual([
    'up',
    'late',
    'late',
    'down',
  ]);
  for (const status of ['paused', 'new', 'down'] as const)
    expect(computeStatus({ ...check, status }, new Date(0))).toBe(status);
});

it.each([
  'file:///etc',
  'http://localhost',
  'https://127.1',
  'http://[::ffff:127.0.0.1]',
  'https://169.254.169.254',
  'http://10.0.0.1',
  'https://192.168.1.1',
  'http://[fc00::1]',
])('refuses %s', async (url) => {
  await expect(webhookTarget(url)).rejects.toThrow();
});

it('fails closed without evaluator credentials', async () => {
  const original = process.env.CRON_EVAL_SECRET;
  try {
    delete process.env.CRON_EVAL_SECRET;
    const request = new Request('http://localhost/api/checks/evaluate');
    expect((await POST(request)).status).toBe(503);
    process.env.CRON_EVAL_SECRET = 'example-evaluator';
    expect((await POST(request)).status).toBe(401);
  } finally {
    if (original) process.env.CRON_EVAL_SECRET = original;
    else delete process.env.CRON_EVAL_SECRET;
  }
});
