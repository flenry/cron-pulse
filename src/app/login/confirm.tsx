'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/factory/ui/ui';

export function Confirm({ children }: { children: ReactNode }) {
  const [token, setToken] = useState('');
  useEffect(() => {
    function readLink() {
      const fragment = window.location.hash.slice(1);
      if (!/^[\w-]{43}$/.test(fragment)) return;
      history.replaceState(history.state, '', '/login');
      setToken(fragment);
    }
    queueMicrotask(readLink);
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);
  if (!token) return children;
  return (
    <form method="post" action="/api/auth/verify" className="grid gap-5">
      <input type="hidden" name="token" value={token} />
      <p>Continue only if you requested this sign-in link.</p>
      <Button>Continue to workspace</Button>
    </form>
  );
}
