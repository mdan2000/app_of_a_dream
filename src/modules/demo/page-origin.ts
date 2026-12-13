import { headers } from 'next/headers';

/** The site's public origin inside a server page: APP_ORIGIN, else the request's host. */
export async function pageOrigin(): Promise<string> {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) return new URL(configured).origin;
  const h = await headers();
  return `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host') ?? 'localhost'}`;
}
