import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifySignature(body: string, header: string | null, secret: string, now = Math.floor(Date.now() / 1000)) {
  if (!secret || !header) return false;
  const parts = header.split(',').map(part => part.trim());
  const stamp = parts.find(part => /^t=\d+$/.test(part))?.slice(2);
  if (!stamp || Math.abs(now - Number(stamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(stamp + '.' + body).digest();
  return parts.some(part => /^v1=[a-f0-9]{64}$/i.test(part) && timingSafeEqual(expected, Buffer.from(part.slice(3), 'hex')));
}
