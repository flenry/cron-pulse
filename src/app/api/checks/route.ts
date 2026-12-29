import { handle } from '@/lib/check-api';

export function GET(request: Request) {
  return handle(request);
}
export const POST = GET;
