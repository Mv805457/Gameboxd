import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public';
const database = new URL(databaseUrl);
if (!['localhost', '127.0.0.1'].includes(database.hostname) || !database.pathname.endsWith('_test'))
  throw new Error('The browser journey requires a local test database.');
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const prefix = randomUUID().replaceAll('-', '').slice(0, 12);
const email = `e2e-${prefix}@gamelog.test`;
const username = `e2e_${prefix}`;
const secondEmail = `e2e-second-${prefix}@gamelog.test`;
const secondUsername = `second_${prefix}`;
const password = 'synthetic-password-for-test';

test.afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [email, secondEmail] } } });
  await db.game.deleteMany({
    where: { rawgId: 999000001, library: { none: {} }, reviews: { none: {} } },
  });
  await db.$disconnect();
});

test('completes the full 13-step SPEC 21D journey', async ({ page, request, browser }) => {
  const socketReady = new Promise<void>((resolve) =>
    page.on('websocket', (socket) => {
      if (socket.url().includes('/api/v1/socket.io'))
        socket.on('framereceived', (event) => {
          if (typeof event.payload === 'string' && event.payload.startsWith('40')) resolve();
        });
    }),
  );

  // Step 1: Register an account.
  await page.goto('/register');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Check your email for a verification link.')).toBeVisible();

  // Step 2: Verify the account through Mailpit.
  let mail = '';
  await expect
    .poll(
      async () => {
        const response = await request.get(
          `http://127.0.0.1:8025/view/latest.txt?query=${encodeURIComponent(`to:${email}`)}`,
        );
        if (!response.ok()) return 0;
        mail = await response.text();
        return mail;
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  const link = mail.match(/http:\/\/127\.0\.0\.1:5174\/verify-email\?token=[A-Za-z0-9_-]+/)?.[0];
  expect(link).toBeTruthy();
  await page.goto(link!);
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(page.getByText('Email verified. You can now sign in.')).toBeVisible();

  // Step 3: Log in.
  await page.getByRole('link', { name: 'Go to sign in' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My library.' })).toBeVisible();
  await socketReady;

  // Step 4: Search for a game.
  await page.getByRole('link', { name: 'Find games' }).click();
  await page.getByLabel('Search games').fill('Test Cartridge');
  await expect(page).toHaveURL(/q=Test/);
  await page.getByRole('link', { name: /Test Cartridge/ }).click();

  // Step 5: Add it to the wishlist.
  await page.getByRole('button', { name: 'Add to wishlist' }).click();
  await expect(page.getByRole('link', { name: 'In your library' })).toBeVisible();

  // Step 6: Change its status to currently playing.
  await page.getByRole('link', { name: 'In your library' }).click();
  await page.getByLabel('Status for Test Cartridge').selectOption('PLAYING');
  await expect(page.locator('.stats-strip')).toContainText('1');

  // Step 7: Record a gameplay session.
  await page.getByRole('button', { name: 'Log time' }).click();
  await page.getByLabel('Minutes').fill('30');
  await page.getByRole('button', { name: 'Save session' }).click();
  await expect(page.locator('.stats-strip')).toContainText('30m');

  // Step 8: Complete the game.
  await page.getByLabel('Status for Test Cartridge').selectOption('COMPLETED');
  await expect(page.locator('.stats-strip')).toContainText('COMPLETED');

  // Step 9: Submit a review.
  await page.getByRole('link', { name: 'Test Cartridge', exact: true }).click();
  await page.getByLabel('Your review').fill('A synthetic review for the browser test.');
  await page.getByRole('button', { name: 'Publish review' }).click();
  await expect(page.getByText('A synthetic review for the browser test.')).toBeVisible();

  // Step 12 (verified before follow): View updated analytics with real data and both exports.
  await page.goto('/analytics');
  await expect(page.getByRole('heading', { name: 'Your insights.' })).toBeVisible();
  await expect(page.locator('.stats-strip').filter({ hasText: 'TIME IN RANGE' })).toContainText(
    '0.5h',
  );
  await expect(page.getByRole('img', { name: /Bar chart of monthly gaming hours/ })).toBeVisible();
  const jsonDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const exported = JSON.parse(await readFile(await (await jsonDownload).path(), 'utf8'));
  expect(exported.profile.username).toBe(username);
  expect(exported.profile.passwordHash).toBeUndefined();
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const csv = await readFile(await (await csvDownload).path(), 'utf8');
  expect(csv).toContain('Test Cartridge');

  // Step 10: Follow another test user.
  const headers = { 'X-GameLog-Request': '1', Origin: 'http://127.0.0.1:5174' };
  const secondRegistration = await request.post('http://127.0.0.1:3101/api/v1/auth/register', {
    headers,
    data: { email: secondEmail, username: secondUsername, password },
  });
  expect(secondRegistration.status()).toBe(201);
  let secondMail = '';
  await expect
    .poll(
      async () => {
        const response = await request.get(
          `http://127.0.0.1:8025/view/latest.txt?query=${encodeURIComponent(`to:${secondEmail}`)}`,
        );
        if (!response.ok()) return '';
        secondMail = await response.text();
        return secondMail;
      },
      { timeout: 15_000 },
    )
    .toContain('/verify-email?token=');
  const secondToken = secondMail.match(/verify-email\?token=([A-Za-z0-9_-]+)/)?.[1];
  expect(secondToken).toBeTruthy();
  expect(
    (
      await request.post('http://127.0.0.1:3101/api/v1/auth/verify-email', {
        headers,
        data: { token: secondToken },
      })
    ).status(),
  ).toBe(200);
  const secondContext = await browser.newContext({ baseURL: 'http://127.0.0.1:5174' });
  const secondPage = await secondContext.newPage();
  await secondPage.goto('/login');
  await secondPage.getByLabel('Email address').fill(secondEmail);
  await secondPage.getByLabel('Password', { exact: true }).fill(password);
  await secondPage.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(secondPage.getByRole('heading', { name: 'My library.' })).toBeVisible();
  await secondPage.goto('/people');
  await expect(secondPage.getByRole('heading', { name: 'Players, not profiles.' })).toBeVisible();
  await secondPage.getByLabel('Search players').fill(username);
  await secondPage.getByRole('link', { name: new RegExp(username) }).click();
  await secondPage.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(secondPage.getByRole('button', { name: 'Following' })).toBeVisible();

  // Step 11: The notification from the follow arrives in the inbox.
  await page.goto('/notifications');
  await expect(page.getByText(`@${secondUsername}`)).toBeVisible();
  await expect(page.getByText('started following you.')).toBeVisible();
  await secondContext.close();

  // Step 13: Log out.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Sign in', exact: true }),
  ).toBeVisible();
});
