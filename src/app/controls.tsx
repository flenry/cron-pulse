'use client';

import { useState } from 'react';
import { labels } from '@/lib/status';

export function Copy({ value, label }: { value: string; label: string }) {
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Copied');
    } catch {
      window.prompt('Copy this value', value);
    }
    setTimeout(() => setFeedback(''), 1800);
  }
  return (
    <button type="button" className="control" onClick={copy}>
      {feedback || label}
    </button>
  );
}

export function Status({ status }: { status: keyof typeof labels }) {
  return (
    <span role="status" className={'signal ' + status}>
      {labels[status]}
    </span>
  );
}
