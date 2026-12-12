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
  await input.fill('I want to meet people interested in design and board games.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByTestId('chat-progress')).toContainText('1 of 5');
  await page.reload();
  await expect(page.getByTestId('chat-progress')).toContainText('1 of 5');
  await input.fill('Madrid, comfort 3, medium group, weekday evening, 15 euros');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByTestId('chat-progress')).toContainText('5 of 5');
  await page.getByRole('link', { name: 'See what I learned' }).click();

  // S5 waiting
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByTestId('status-card')).toContainText("We're finding your group.");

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
  await page.getByTestId('status-invitation-link').click();
  await expect(page).toHaveURL(/\/invitation\//);
  await expect(page.getByTestId('invitation-when')).not.toBeEmpty();
  await expect(page.getByTestId('invitation-where')).toContainText('Madrid');
  await expect(page.getByTestId('invitation-host')).not.toBeEmpty();
});
