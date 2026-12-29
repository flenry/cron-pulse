import { lookup } from 'node:dns/promises';
import { BlockList } from 'node:net';
import http from 'node:http';
import https from 'node:https';
import type { Check } from '@/db/schema';
import { MemoryEmailProvider, ResendEmailProvider } from './email';
import { local, origin } from './site';

const reserved = new BlockList();
for (const range of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
]) {
  const [address, bits] = range.split('/');
  reserved.addSubnet(address, Number(bits));
}

export async function webhookTarget(value: string) {
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hostname.includes(':') ||
    url.hostname.replace(/\.$/, '') === 'localhost'
  )
    throw new Error('Invalid webhook');
  const records = await lookup(url.hostname, { family: 4, all: true });
  if (!records.length || records.some((r) => reserved.check(r.address))) throw new Error('Private address');
  return { url, address: records[0].address };
}

async function post(value: string, payload: object) {
  const { url, address } = await webhookTarget(value);
  const transport = url.protocol === 'https:' ? https : http;
  await new Promise<void>((resolve, reject) => {
    const req = transport.request(
      url,
      {
        method: 'POST',
        agent: false,
        family: 4,
        signal: AbortSignal.timeout(5000),
        lookup: (_, __, done) => done(null, address, 4),
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        res.destroy();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) resolve();
        else reject(new Error('Delivery rejected'));
      },
    );
    req.on('error', reject);
    req.end(JSON.stringify(payload));
  });
}

export async function notify(check: Check, to: string) {
  const email = local && !process.env.RESEND_API_KEY ? new MemoryEmailProvider() : new ResendEmailProvider();
  const subject = 'Cron Pulse · ' + check.name + (check.status === 'down' ? ' is down' : ' recovered');
  const text = subject + '\n' + origin + '/app';
  const chat = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const tasks = [email.send({ to, subject, text })];
  for (const url of check.webhookUrl?.split('\n') ?? []) {
    tasks.push(
      post(url, {
        content: text,
        text: chat,
        name: check.name,
        status: check.status,
        at: check.updatedAt,
        allowed_mentions: { parse: [] },
      }),
    );
  }
  const results = await Promise.allSettled(tasks);
  if (results.some((r) => r.status === 'rejected')) console.error('Alert delivery failed for check', check.id);
}
