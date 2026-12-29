import type { Check } from '@/db/schema';

export function computeStatus(
  check: Pick<Check, 'status' | 'nextDueAt' | 'graceSeconds'>,
  now: Date,
): Check['status'] {
  if (check.status === 'paused' || check.status === 'new' || check.status === 'down' || !check.nextDueAt)
    return check.status;
  const elapsed = now.getTime() - check.nextDueAt.getTime();
  return elapsed <= 0 ? 'up' : elapsed <= check.graceSeconds * 1000 ? 'late' : 'down';
}

export const labels = { up: 'Up', down: 'Down', late: 'Late', new: 'New', paused: 'Paused' };

export function planLimits(paid: boolean) {
  return paid ? { maximum: 100, minimum: 60 } : { maximum: 5, minimum: 300 };
}
