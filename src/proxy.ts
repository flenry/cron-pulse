import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  try {
    decodeURIComponent(request.nextUrl.pathname);
    return NextResponse.next();
  } catch {
    return NextResponse.rewrite(new URL('/no-page-at-this-address', request.url), { status: 404 });
  }
}

export const config = { matcher: ['/((?!_next/static|_next/image|api/health).*)'] };
