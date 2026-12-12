import { expect, test } from '@playwright/test';

/**
 * Post-deploy smoke (NFR10.2) against PROD_URL (E2E_BASE_URL). Read-only: it signs in and loads
 * screens, and writes nothing except the session.
 */
test('health, MCP, S1 and the approver screen respond', async ({ page, request }) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: 'ok' });

  const mcp = await request.post('/api/mcp', {
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'health', arguments: {} },
    },
  });
  expect(mcp.status()).toBe(200);
  const body = (await mcp.json()) as { result: { content: Array<{ text: string }> } };
  expect(JSON.parse(body.result.content[0]!.text)).toEqual({ status: 'ok' });

  const started = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('sign-in-continue')).toBeVisible();
  expect(Date.now() - started).toBeLessThan(3_000);

  await page.getByTestId('sign-in-approver-toggle').click();
  await page.getByTestId('sign-in-email').fill(process.env.SMOKE_APPROVER_EMAIL!);
  await page.getByTestId('sign-in-password').fill(process.env.SMOKE_APPROVER_PASSWORD!);
  await page.getByTestId('sign-in-submit-approver').click();
  await expect(page).toHaveURL(/\/approver$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
