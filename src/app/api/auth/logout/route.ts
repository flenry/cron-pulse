import { stopSession } from '@/lib/auth/current';
import { back, form } from '@/lib/site';

export const POST = form(async () => {
  await stopSession();
  return back('/login');
});
