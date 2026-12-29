import { db } from '@/db/client';
import { currentUser } from '@/lib/auth/current';
import { back, form, origin } from '@/lib/site';
import { billingProvider, UnconfiguredBillingProvider, type BillingProvider } from './index';
import { managedPlan, simulate } from './store';

export function billingAction(action: 'portal' | 'checkout') {
  return form(async () => {
    const user = await currentUser();
    if (!user) return back('/login');
    const provider: BillingProvider = billingProvider();
    if (provider instanceof UnconfiguredBillingProvider) return back('/app?unconfigured=1');
    const plan = await managedPlan(db(), user.id, provider);
    if (Boolean(plan) !== (action === 'portal')) return back('/app');
    try {
      const result = plan ? await provider.portal(plan.customerId, origin) : await provider.checkout(user, origin);
      if (provider.mode === 'test' && result.simulation) await simulate(db(), user.id, result.simulation);
      return back(result.url);
    } catch {
      return back('/app?failed=1');
    }
  });
}
