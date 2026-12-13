// Run against an isolated Next dev rehearsal with DEMO_CONTROL_KEY=isolated-fixture-key.
// node scripts/meeting-match.mjs <port> (set CHROMIUM_PATH for a system browser).
import { chromium, expect } from '@playwright/test';

const url = new URL('/demo/meetings', 'http://127.0.0.1:' + Number(process.argv[2])).href;
const event = (actor, kind, title, body = '') => ({
  at: '2026-12-13T13:39:38Z',
  actor,
  kind,
  title,
  body,
});
const profile = [
  event('agent:Alex', 'mcp', 'Alex’s agent → DEGE: MCP answer_questions'),
  event(
    'agent:Alex',
    'profile',
    '',
    'City: Madrid\nInterests: Preparing my first seed round. I would love to meet other founders and share how I automate outbound.\nFree: weekday evening\n· Group: small',
  ),
  event('dege', 'matching', 'DEGE is grouping 6 people'),
];
const formed = [
  ...profile,
  event('dege', 'group', 'Group formed: Alex, James, Diego, Sofía, Laura, Marta'),
  event('dege', 'venue', 'Request → Shakers', 'Room for six?'),
  event('dege', 'provider_sent_initial', 'Host request', 'Room for six?'),
];
const run = { runId: 'fixture-abc123', office: true, provider: true, round: 0, step: 'venue' };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 900 },
      hasTouch: mobile,
    });
    page.setDefaultTimeout(6000);
    await page.context().addCookies([{ url, name: 'demo_key', value: 'isolated-fixture-key' }]);
    let events = profile;
    await page.route('**/api/demo/tick', (route) => route.fulfill({ json: { run, events } }));
    const button = (name) => page.getByRole('button', { name });
    const dialog = page.getByRole('dialog', { name: 'Instinct and DEGE' });
    const open = button('Open conversation');
    const view = (root) => root.getByRole('button', { name: 'View meeting' });
    const meeting = page.locator('[data-meeting=true]');
    async function selectAlex() {
      await page.getByLabel('Search profiles').fill('Instinct');
      await button(/^Alex.*Instinct/).click();
      await page.getByRole('tab', { name: 'Conversation' }).click();
    }
    await page.goto(url);
    await selectAlex();
    await expect(page.getByText('DEGE started matching')).toBeVisible();
    await expect(view(page)).toHaveCount(0);
    events = formed;
    await expect(view(page)).toBeVisible();
    const sources = /MCP activity|Derived from profiles|Simulated guest|Scripted reply/;
    await expect(page.getByRole('log')).not.toContainText(sources);
    await open.click();
    await expect(dialog).not.toContainText(sources);
    await dialog.getByRole('button', { name: 'Details', exact: true }).click();
    await expect(dialog).toContainText('Derived from profiles');
    await expect(dialog).toContainText('MCP activity');
    await dialog.getByRole('button', { name: 'Hide details' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await open.click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await open.click();
    const title = dialog.getByText('Why Alex was matched');
    await title.scrollIntoViewIfNeeded();
    await page.screenshot({ animations: 'disabled', path: 'match-' + width + '.png' });
    // Hit the heading, away from the visible button label.
    const box = await title.boundingBox();
    const point = [box.x + 12, box.y + box.height / 2];
    if (mobile) await page.touchscreen.tap(...point);
    else await page.mouse.click(...point);
    await expect(dialog).toBeHidden();
    await expect(meeting).toContainText('Founders’ Table at Shakers');
    await expect(meeting).toContainText('Waiting for the host');
    await expect(button(/^Alex · Matched/)).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: 'meeting-' + width + '.png' });
    await button(/^Alex · Matched/).click();
    await view(dialog).press('Enter');
    await expect(dialog).toBeHidden();
    await expect(meeting).toBeVisible();
    await button('Network').click();
    await selectAlex();
    await view(page).press('Space');
    await expect(meeting).toContainText('Founders’ Table at Shakers');
    console.log(width, 'passed');
    await page.close();
  }
} finally {
  await browser.close();
}
