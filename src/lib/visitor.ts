import { headers } from 'next/headers';

export function visitorFrom(header: (name: string) => string | null): string {
  const hops = (header('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return hops.at(-1) ?? 'direct';
}

export async function clientAddress(): Promise<string> {
  const h = await headers();
  return visitorFrom((name) => h.get(name));
}
