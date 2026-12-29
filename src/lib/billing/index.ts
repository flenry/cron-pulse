type Environment = Record<string, string | undefined>;
type Account = { id: number; email: string };
type Destination = { url: string; simulation?: 'active' | 'canceled' };

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Stripe response');
  return value as Record<string, unknown>;
}

function destination(url: unknown): Destination {
  if (typeof url !== 'string' || new URL(url).protocol !== 'https:') throw new Error('Invalid Stripe destination');
  return { url };
}

export interface BillingProvider {
  readonly mode: 'test' | 'stripe';
  checkout(user: Account, origin: string): Promise<Destination>;
  portal(customerId: string, origin: string): Promise<Destination>;
}

export class TestBillingProvider implements BillingProvider {
  readonly mode = 'test';
  async checkout(): Promise<Destination> {
    return { url: '/app', simulation: 'active' };
  }
  async portal(): Promise<Destination> {
    return { url: '/app', simulation: 'canceled' };
  }
}

export class StripeBillingProvider implements BillingProvider {
  readonly mode = 'stripe';
  private readonly key: string;
  private readonly price: string | undefined;

  constructor(key: string, price: string | undefined) {
    this.key = key;
    this.price = price;
  }

  private async request(path: string, fields?: Record<string, string>, idempotencyKey?: string) {
    const headers = new Headers({ Authorization: 'Bearer ' + this.key });
    if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
    const response = await fetch('https://api.stripe.com/v1/' + path, {
      headers, cache: 'no-store', signal: AbortSignal.timeout(8000),
      ...(fields ? { method: 'POST', body: new URLSearchParams(fields) } : {}),
    });
    if (!response.ok) throw new Error('Stripe request failed');
    return record(await response.json());
  }

  async checkout(user: Account, origin: string): Promise<Destination> {
    if (!this.price || !process.env.STRIPE_WEBHOOK_SECRET) throw new Error('Configure Stripe price and webhooks');
    const { url } = await this.request('checkout/sessions', {
      mode: 'subscription', customer_email: user.email,
      'line_items[0][price]': this.price, 'line_items[0][quantity]': '1',
      'subscription_data[metadata][userId]': String(user.id),
      success_url: origin + '/app?checkout=returned', cancel_url: origin + '/app',
    }, ['checkout', user.id, this.price, Math.floor(Date.now() / 1800000)].join('-'));
    return destination(url);
  }

  async portal(customerId: string, origin: string): Promise<Destination> {
    const { url } = await this.request('billing_portal/sessions', { customer: customerId, return_url: origin + '/app' });
    return destination(url);
  }

  async subscription(id: string) {
    if (!this.price) throw new Error('Configure Stripe price');
    const sub = await this.request('subscriptions/' + encodeURIComponent(id));
    const userId = Number(record(sub.metadata).userId);
    if (!Number.isSafeInteger(userId) || userId < 1 || sub.id !== id) return null;
    const items = record(sub.items).data;
    if (!Array.isArray(items) || typeof sub.customer !== 'string' || typeof sub.status !== 'string') throw new Error('Invalid Stripe subscription');
    const matches = items.some(item => record(record(item).price).id === this.price);
    return { subscriptionId: id, customerId: sub.customer, userId, provider: this.mode, status: matches ? sub.status : 'inactive' };
  }
}

export const PAID_STATUSES = ['active', 'trialing'] as const;
export const MANAGED_STATUSES = ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'] as const;

export function billingState(status?: string) {
  const paid = status !== undefined && (PAID_STATUSES as readonly string[]).includes(status);
  const managed = status !== undefined && (MANAGED_STATUSES as readonly string[]).includes(status);
  return { paid, managed, action: (managed ? '/api/billing/portal' : '/api/billing/checkout') as '/api/billing/portal' | '/api/billing/checkout' };
}

function isLocal(env: Environment) {
  const url = env.APP_URL?.trim();
  if (!url) return env.NODE_ENV !== 'production';
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

export class UnconfiguredBillingProvider implements BillingProvider {
  readonly mode = 'stripe';
  private readonly reason: string;

  constructor(reason: string) {
    this.reason = reason;
  }

  async checkout(): Promise<Destination> {
    throw new Error(this.reason);
  }

  async portal(): Promise<Destination> {
    throw new Error(this.reason);
  }
}

export function billingProvider(env: Environment = process.env): BillingProvider {
  const allowTest = isLocal(env) && env.NODE_ENV !== 'production';
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (env.BILLING_MODE === 'test') {
    return allowTest
      ? new TestBillingProvider()
      : new UnconfiguredBillingProvider('Test billing is disabled in production. Remove BILLING_MODE=test and set STRIPE_SECRET_KEY.');
  }
  if (key) return new StripeBillingProvider(key, env.STRIPE_PRICE_ID);
  return allowTest
    ? new TestBillingProvider()
    : new UnconfiguredBillingProvider('Billing is not configured for production. Set STRIPE_SECRET_KEY to enable checkout.');
}
