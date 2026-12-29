import { createHash, randomBytes } from 'node:crypto';

export function issueToken(now = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return { token, tokenHash, expiresAt: new Date(now + 15 * 60_000) };
}
