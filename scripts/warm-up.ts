/**
 * `npm run warm-up -- <base-url>` (or WARM_UP_URL / PROD_URL): wakes the app and Neon before
 * the demo by calling /api/health and the MCP endpoint. Exits non-zero if either is not 200.
 */
const base = (process.argv[2] ?? process.env.WARM_UP_URL ?? process.env.PROD_URL ?? '').replace(
  /\/$/,
  '',
);

async function check(name: string, request: () => Promise<Response>): Promise<boolean> {
  const started = Date.now();
  try {
    const response = await request();
    console.log(`${name}: ${response.status} in ${Date.now() - started} ms`);
    return response.status === 200;
  } catch (error) {
    console.error(`${name}: failed (${error instanceof Error ? error.message : String(error)})`);
    return false;
  }
}

async function main(): Promise<void> {
  if (!base) throw new Error('Pass the base URL, or set WARM_UP_URL or PROD_URL');
  const timeout = () => AbortSignal.timeout(60_000);
  const health = await check('/api/health', () =>
    fetch(`${base}/api/health`, { signal: timeout() }),
  );
  const mcp = await check('/api/mcp', () =>
    fetch(`${base}/api/mcp`, {
      method: 'POST',
      signal: timeout(),
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'health', arguments: {} },
      }),
    }),
  );
  if (!health || !mcp) process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
