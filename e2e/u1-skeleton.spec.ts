import { expect, test, type Page } from '@playwright/test';

/**
 * Walking-skeleton journey (W3): sign in -> S2 -> our agent (S3 chat, 5 parts) -> S5 waiting
 * -> approver approves in a second context -> S5 invited -> S6 time, venue, host.
 * Runs against the local build with LLM_MODE=fake and the seeded test database.
 */

async function expectEveryInputLabelled(page: Page) {
  const unlabelled = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input, select, textarea'))
      .filter((el) => (el as HTMLInputElement).type !== 'hidden')
      .filter((el) => {
        const id = el.getAttribute('id');
        const byFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
        return !byFor && !el.closest('label') && !el.getAttribute('aria-label');
      })
      .map((el) => el.outerHTML),
  );
  expect(unlabelled).toEqual([]);
}

test('S1 accessibility: labels, Tab order and the lang attribute', async ({ page }) => {
  await page.goto('/');
  await expectEveryInputLabelled(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByTestId('sign-in-name').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('sign-in-email')).toBeFocused();
  await page.getByTestId('sign-in-name').fill('Ana');
  await page.getByTestId('sign-in-email').fill('ana@example.com');
  await page.getByTestId('sign-in-email').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('sign-in-continue')).toBeFocused();

  await page.getByTestId('lang-es').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByTestId('sign-in-continue')).toHaveText('Continuar');
});

test('skeleton journey: sign in -> profile -> round -> approve -> invitation', async ({
  page,
  browser,
}) => {
  const email = `e2e-${Date.now()}@example.com`;

  // S1 -> S2
  await page.goto('/');
  await page.getByTestId('sign-in-name').fill('Rafael');
  await page.getByTestId('sign-in-email').fill(email);
  await page.getByTestId('sign-in-continue').click();
  await expect(page).toHaveURL(/\/connect$/);

  // S2 -> S3 (our agent)
  await page.getByTestId('connect-our-agent').click();
  await expect(page).toHaveURL(/\/chat$/);
  await expectEveryInputLabelled(page);

  // S3: use the deterministic conversation and resume after the first answer.
  const input = page.getByRole('textbox');
  await input.fill('I want to meet designers. I can help with branding.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByTestId('chat-progress')).toContainText('1 of 5');
  await page.reload();
  await expect(page.getByTestId('chat-progress')).toContainText('1 of 5');
  await expect(page.getByRole('log')).toContainText('I can help with branding.');
  await expect(page.getByRole('log')).toContainText('How comfortable');
  await input.fill('Madrid, comfort 3, medium group, weekday evening, 15 euros');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByTestId('chat-progress')).toContainText('5 of 5');
  await page.getByRole('link', { name: 'See what I learned' }).click();

  // My profile: what we learned, editable.
  await expect(page).toHaveURL(/\/me\/profile$/);
  await expect(page.getByTestId('nav-profile')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('branding', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit How I can help' }).click();
  await page.getByRole('textbox', { name: 'How I can help' }).fill('Product design');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Product design', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Product design', { exact: true })).toBeVisible();

  // My meetings (S5 waiting), through the navigation.
  await page.getByTestId('nav-meetings').click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByTestId('status-card')).toContainText("We're finding your group.");
  await expect(page.getByTestId('my-meetings-empty')).toBeVisible();

  // Approver, second context
  const approverContext = await browser.newContext();
  const approver = await approverContext.newPage();
  await approver.goto('/');
  await approver.getByTestId('sign-in-approver-toggle').click();
  await approver.getByTestId('sign-in-email').fill(process.env.SEED_APPROVER_EMAIL!);
  await approver.getByTestId('sign-in-password').fill(process.env.SEED_APPROVER_PASSWORD!);
  await approver.getByTestId('sign-in-submit-approver').click();
  await expect(approver).toHaveURL(/\/approver$/);
  const ticket = approver.locator('[data-testid^="ticket-row-"]').first();
  await expect(ticket).toContainText('Madrid');
  await ticket.locator('select').selectOption({ index: 1 });
  await ticket.getByRole('button', { name: 'Approve' }).click();
  await expect(approver.getByText('Approved. Invitations sent.')).toBeVisible();
  await approverContext.close();

  // S5 invited (status polls every 3 s) -> S6
  await expect(page.getByTestId('status-card')).toContainText("You're invited!", {
    timeout: 15_000,
  });
  // My-meetings plan step 3: the meeting is listed on S5 with its place link and answers.
  await page.reload();
  const mine = page.getByTestId('my-meeting').first();
  await expect(mine.getByTestId('my-meeting-state')).toHaveText('Invited');
  await expect(mine.getByTestId('my-meeting-where')).toContainText('Madrid');
  await expect(mine.getByTestId('my-meeting-map')).toHaveAttribute('href', /^https:\/\//);
  await expect(mine.getByTestId('my-meeting-accept')).toBeVisible();
  await expect(mine.getByTestId('my-meeting-decline')).toBeVisible();
  await expect(mine.getByTestId('my-meeting-details')).toHaveAttribute('href', /^\/invitation\//);
  await page.getByTestId('status-invitation-link').click();
  await expect(page).toHaveURL(/\/invitation\//);
  await expect(page.getByTestId('invitation-when')).not.toBeEmpty();
  await expect(page.getByTestId('invitation-where')).toContainText('Madrid');
  await expect(page.getByTestId('invitation-host')).not.toBeEmpty();

  // Meetings plan step 1: why we matched you, price, 2 hours, map and calendar.
  await expect(page.getByTestId('invitation-reason')).not.toBeEmpty();
  await expect(page.getByTestId('invitation-duration')).toHaveText('2 hours');
  await expect(page.getByTestId('invitation-calendar')).toHaveAttribute('href', /calendar\.ics$/);

  // U4 + meetings plan step 2: accept, then cancel the place (after confirming), then rejoin.
  await page.getByTestId('invitation-accept').click();
  await expect(page.getByText('See you there!')).toBeVisible();
  await expect(page.getByTestId('invitation-going')).toHaveText("You're going");
  await expect(page.getByRole('button', { name: "Can't go" })).toHaveCount(0);
  await page.getByTestId('invitation-cancel-place').click();
  await expect(page.getByRole('alertdialog')).toContainText('Cancel your place?');
  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(
    page.getByText("Thanks for telling us. We'll find you another group."),
  ).toBeVisible();
  await page.getByTestId('invitation-rejoin').click();
  await expect(page.getByText('See you there!')).toBeVisible();

  // Meetings plan steps 3-4: the approver finds it under Upcoming and cancels it.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await manager.goto('/');
  await manager.getByTestId('sign-in-approver-toggle').click();
  await manager.getByTestId('sign-in-email').fill(process.env.SEED_APPROVER_EMAIL!);
  await manager.getByTestId('sign-in-password').fill(process.env.SEED_APPROVER_PASSWORD!);
  await manager.getByTestId('sign-in-submit-approver').click();
  await expect(manager).toHaveURL(/\/approver$/);
  await manager.getByTestId('meetings-tab-upcoming').click();
  const meeting = manager.locator('[data-testid^="ticket-row-"]', { hasText: 'Rafael' }).first();
  await expect(meeting).toContainText('Madrid');
  await meeting.locator('[data-testid^="meeting-cancel-"]').click();
  await expect(manager.getByRole('alertdialog')).toContainText('Cancel this meeting?');
  await manager.getByTestId('confirm-dialog-confirm').click();
  await expect(manager.getByText('Meeting cancelled. Members were told.')).toBeVisible();
  await managerContext.close();

  // S6 and S5 now say the meeting was cancelled.
  await page.reload();
  await expect(page.getByText(/was cancelled/)).toBeVisible();
  await page.goto('/me');
  await expect(page.getByTestId('status-card')).toContainText('was cancelled', {
    timeout: 15_000,
  });
  await expect(page.getByTestId('my-meeting').first().getByTestId('my-meeting-state')).toHaveText(
    'Cancelled',
  );
  await expect(page.getByTestId('my-meeting-accept')).toHaveCount(0);
});

test('S3 Spanish short answers, invalid budget, other city and restored conversation', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('lang-es').click();
  await page.getByTestId('sign-in-name').fill('Lucía');
  await page.getByTestId('sign-in-email').fill(`es-${Date.now()}@example.test`);
  await page.getByTestId('sign-in-continue').click();
  await page.getByTestId('connect-our-agent').click();
  const send = async (text: string, done: number) => {
    await page.getByRole('textbox').fill(text);
    const received = page.waitForResponse(
      (r) => r.url().endsWith('/api/chat/messages') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Enviar' }).click();
    expect((await received).ok()).toBe(true);
    await expect(page.getByTestId('chat-progress')).toHaveText('Perfil ' + done + ' de 5');
  };
  await send('Busco diseñadores y puedo ayudar con marketing', 1);
  await send('4, grupos pequeños', 2);
  await send('Sábado por la mañana', 3);
  await send('15,50 euros', 3);
  await send('15', 4);
  await send('Granada', 5);
  await page.reload();
  await expect(page.getByText(/La demo solo funciona/)).toHaveCount(1);
  await expect(page.getByRole('log')).toContainText('4, grupos pequeños');
  await page.getByRole('link', { name: 'Ver lo que he aprendido' }).click();
  await expect(page.getByText('marketing', { exact: true })).toBeVisible();
  await expect(page.getByText('15 EUR', { exact: true })).toBeVisible();
});
