/** The site's public origin for links in agent-facing text: APP_ORIGIN, else the request's own. */
export function publicOrigin(request: Request): string {
  const configured = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '');
  if (configured) return new URL(configured).origin;
  return new URL(request.url).origin;
}
