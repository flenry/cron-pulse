import { db } from '@/db/client';
import { Invalid, ping } from './monitor';

export async function body(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > 32768) {
      await reader.cancel();
      throw new Invalid('Payload too large.', 413);
    }
    text += decoder.decode(value, { stream: true });
  }
}

export function object(text: string): Record<string, unknown> {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Invalid('Expected a JSON object.');
  return data;
}

export function failure(error: unknown) {
  if (error instanceof Invalid) return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof SyntaxError) return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  throw error;
}

function integer(value: unknown, minimum: number) {
  if (value == null) return null;
  if (
    !['string', 'number'].includes(typeof value) ||
    !/^-?\d+$/.test(String(value)) ||
    Number(value) < minimum ||
    Number(value) > 2147483647
  )
    throw new Invalid('Invalid ping metadata.');
  return Number(value);
}

export function intake(kind: 'success' | 'fail') {
  return async (request: Request, context: { params: Promise<{ token: string }> }) => {
    try {
      const { token } = await context.params;
      const text = await body(request);
      const query = new URL(request.url).searchParams;
      const data = text && request.headers.get('content-type')?.includes('application/json') ? object(text) : {};
      const note = data.note ?? query.get('note') ?? (Object.keys(data).length ? null : text);
      const details = {
        durationMs: integer(data.durationMs ?? query.get('durationMs'), 0),
        exitCode: integer(data.exitCode ?? query.get('exitCode'), -2147483648),
        note: typeof note === 'string' ? note : null,
      };
      const result =
        token === 'demo'
          ? { ok: true, status: kind === 'fail' ? 'down' : 'up', receivedAt: new Date() }
          : await ping(db(), token, kind, details);
      return Response.json(result ?? { ok: false }, {
        status: result ? 200 : 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch (error) {
      return failure(error);
    }
  };
}
