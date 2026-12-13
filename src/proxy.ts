import { NextResponse, type NextRequest } from 'next/server';
import { demoMode } from '@/modules/demo/config';

export function proxy(request: NextRequest) {
  if (!demoMode() || request.nextUrl.searchParams.has('login')) return NextResponse.next();

  // Serve the standalone document without the signed-in app shell or its global styles.
  const url = request.nextUrl.clone();
  url.pathname = '/traced';
  return NextResponse.rewrite(url);
}

export const config = { matcher: '/' };
