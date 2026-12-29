import { db } from '@/db/client';
import { billingProvider, StripeBillingProvider } from '@/lib/billing';
import { verifySignature } from '@/lib/billing/signature';
import { synchronize } from '@/lib/billing/store';

export async function POST(request: Request) {
  const provider = billingProvider();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!(provider instanceof StripeBillingProvider) || !secret) return new Response(null, { status: 503 });
  const body = await request.text();
  if (!verifySignature(body, request.headers.get('stripe-signature'), secret)) return new Response(null, { status: 400 });
  const event = JSON.parse(body);
  if (typeof event.type === 'string' && event.type.startsWith('customer.subscription.')) {
    const id = event.data?.object?.id;
    if (typeof event.id !== 'string' || typeof id !== 'string' || !/^sub_\w+$/.test(id)) return new Response(null, { status: 400 });
    await synchronize(db(), provider, event.id, id);
  }
  return new Response(null, { status: 204 });
}
