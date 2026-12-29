const configured = new URL(process.env.APP_URL || (process.env.NODE_ENV === 'production' ? 'https://cron-pulse.exe.xyz' : 'http://localhost:3000'));
export const local = ['localhost', '127.0.0.1', '[::1]'].includes(configured.hostname);
if (!local && configured.protocol !== 'https:') throw new Error('APP_URL requires HTTPS');
export const origin = configured.origin;

export function form(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    if (request.headers.get('origin') !== origin) return new Response(null, { status: 403 });
    return handler(request);
  };
}

export function back(path: string) {
  return new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });
}
