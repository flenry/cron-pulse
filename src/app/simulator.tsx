'use client';

import { useState } from 'react';
import { Copy, Status } from './controls';

const samples = [
  38, 52, 44, 51, 56, 46, 38, 61, 51, 42, 70, 55, 47, 38, 54, 68, 59, 44, 52, 38, 41, 59, 75, 57, 47, 41, 50, 57,
  48, 37, 49, 62, 52, 40, 44, 56, 68, 51, 48, 45,
];
type State = 'up' | 'late' | 'down';
const events = { up: 'Ping received', late: 'Grace period started', down: 'Job failed' };

export function Simulator({ origin }: { origin: string }) {
  const [log, setLog] = useState<{ status: State; ms: number; time: string }[]>([
    { status: 'up', ms: 45, time: 'Example' },
  ]);
  const current = log[0];
  function simulate(status: State) {
    const ms = status === 'late' ? 0 : status === 'down' ? 94 : samples[log.length % samples.length];
    setLog([{ status, ms, time: new Date().toISOString().slice(11, 19) }, ...log].slice(0, 40));
  }
  const command = 'curl -fsS -m 10 ' + origin + '/api/ping/demo';
  return (
    <section className="sim" aria-label="Heartbeat simulator" data-ui>
      <div className="spread">
        <div>
          <p className="micro">Heartbeat simulator</p>
          <h2>postgres-backup</h2>
        </div>
        <Status status={current.status} />
      </div>
      <div className="trace" aria-hidden="true">
        {[...samples.map((ms) => ({ ms, status: 'up' })), ...log.toReversed()].slice(-40).map((entry, i) => (
          <i key={i} className={entry.status} style={{ height: Math.max(7, entry.ms) + '%' }} />
        ))}
      </div>
      <div className="spread micro">
        <span>Recent pings</span>
        <span>{current.ms ? current.ms + ' ms' : 'Waiting for ping'}</span>
      </div>
      <div className="triggers">
        <button className="control solid" onClick={() => simulate('up')}>
          Send Ping
        </button>
        <button className="control" onClick={() => simulate('late')}>
          Simulate Late
        </button>
        <button className="control" onClick={() => simulate('down')}>
          Trigger Fail
        </button>
      </div>
      <div className="terminal spread">
        <code>{command}</code>
        <Copy value={command} label="Copy" />
      </div>
      <div className="timeline">
        {log.slice(0, 3).map((entry, index) => (
          <div className="spread" key={index}>
            <time>
              {entry.time}
              {entry.time !== 'Example' && ' UTC'}
            </time>
            <span className={entry.status}>{events[entry.status]}</span>
          </div>
        ))}
      </div>
      <p className="micro">Webhook preview</p>
      <pre>{JSON.stringify({ name: 'postgres-backup', status: current.status })}</pre>
    </section>
  );
}
