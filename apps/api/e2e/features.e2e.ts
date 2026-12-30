import { test, expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public';
const database = new URL(databaseUrl);
if (!['localhost', '127.0.0.1'].includes(database.hostname) || !database.pathname.endsWith('_test'))
  throw new Error('The feature E2E suite requires a local test database.');
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const api = 'http://127.0.0.1:3101/api/v1';
const web = 'http://127.0.0.1:5174';
const headers = { 'X-GameLog-Request': '1', Origin: web };
const password = 'synthetic-password-for-test';
const rawgId = 999000001;
const runId = randomUUID().replaceAll('-', '').slice(0, 8);
const createdEmails: string[] = [];
let userCounter = 0;

type TestUser = { email: string; username: string; password: string };

async function createVerifiedUser(request: APIRequestContext, label: string): Promise<TestUser> {
  userCounter += 1;
  const tag = `${runId}${userCounter}`;
  const email = `e2e-${label}-${tag}@gamelog.test`;
  const username = `e2e_${label}_${tag}`;
  createdEmails.push(email);
  const registration = await request.post(`${api}/auth/register`, {
    headers,
    data: { email, username, password },
  });
  expect(registration.status()).toBe(201);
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
    .toContain('/verify-email?token=');
  const token = mail.match(/verify-email\?token=([A-Za-z0-9_-]+)/)?.[1];
  expect(token).toBeTruthy();
  const verified = await request.post(`${api}/auth/verify-email`, {
    headers,
    data: { token },
  });
  expect(verified.status()).toBe(200);
  return { email, username, password };
}

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My library.' })).toBeVisible({ timeout: 15_000 });
}

async function ensureFixtureGame() {
  return db.game.upsert({
    where: { rawgId },
    update: {},
    create: { rawgId, name: 'Test Cartridge', slug: 'test-cartridge' },
  });
}

async function openSession(browser: Browser, user: TestUser) {
  const context = await browser.newContext({ baseURL: web });
  const page = await context.newPage();
  await signIn(page, user);
  return { context, page };
}

test.afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: createdEmails } } });
  await db.game.deleteMany({
    where: { rawgId, library: { none: {} }, reviews: { none: {} } },
  });
  await db.$disconnect();
});

test('journals a logged session with a milestone on the calendar', async ({ page, request }) => {
  const user = await createVerifiedUser(request, 'journal');
  await signIn(page, user);
  await page.goto(`/games/${rawgId}`);
  await page.getByRole('button', { name: 'Add to wishlist' }).click();
  await expect(page.getByRole('link', { name: 'In your library' })).toBeVisible();
  await page.getByRole('link', { name: 'In your library' }).click();
  await page.getByRole('button', { name: 'Log time' }).click();
  await page.getByLabel('Minutes').fill('75');
  await page.getByLabel(/Milestone/).fill('Reached the first city');
  await page.getByLabel('Notes').fill('A calm evening run.');
  await page.getByRole('button', { name: 'Save session' }).click();
  await expect(page.locator('.stats-strip')).toContainText('1h 15m');

  await page.goto('/journal');
  await expect(page.getByRole('heading', { name: /Journal/ })).toBeVisible();
  await expect(page.getByRole('grid', { name: /Gameplay calendar/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Session history' })).toBeVisible();
  await expect(page.getByText('Reached the first city').first()).toBeVisible();
  await expect(page.getByText('A calm evening run.')).toBeVisible();
  await expect(page.locator('.stats-strip')).toContainText('1h 15m');
});

test('saves and replays searches, and records search history', async ({ page, request }) => {
  const user = await createVerifiedUser(request, 'discover');
  await signIn(page, user);
  await page.goto('/');
  await page.getByLabel('Search games').fill('Test Cartridge');
  await expect(page.getByRole('listbox', { name: 'Search suggestions' })).toBeVisible({
    timeout: 10_000,
  });
  await page.getByLabel('Search games').press('Enter');
  await expect(page).toHaveURL(/q=Test/);
  await page.getByPlaceholder('Name this search').fill('Cartridge favs');
  await page.getByRole('button', { name: 'Save search' }).click();
  await expect(
    page.getByRole('button', { name: 'Delete saved search Cartridge favs' }),
  ).toBeVisible();

  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Delete saved search Cartridge favs' }),
  ).toBeVisible();
  const recent = page
    .getByRole('group', { name: 'Recent searches' })
    .or(page.locator('[aria-label="Recent searches"]'));
  await expect(recent.getByRole('button', { name: 'Test Cartridge' })).toBeVisible();
  await recent.getByRole('button', { name: 'Clear history' }).click();
  await expect(page.locator('[aria-label="Recent searches"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete saved search Cartridge favs' }).click();
  await expect(
    page.getByRole('button', { name: 'Delete saved search Cartridge favs' }),
  ).toHaveCount(0);
});

test('updates profile favorites and uploads an avatar', async ({ page, request }) => {
  const user = await createVerifiedUser(request, 'profile');
  await signIn(page, user);
  await page.goto('/people#profile-settings');
  await page.getByLabel(/Favorite genres/).fill('adventure, rpg');
  await page.getByLabel(/Favorite platforms/).fill('PC, Switch');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=',
    'base64',
  );
  await page.getByLabel('Avatar image').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(page.getByRole('status').filter({ hasText: 'Avatar updated.' })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Save profile' }).click();
  await page.goto(`/people/${user.username}`);
  await expect(page.getByRole('img', { name: `${user.username} avatar` })).toBeVisible();
  await expect(page.getByRole('img', { name: `${user.username} avatar` })).toHaveAttribute(
    'src',
    /\/api\/v1\/uploads\//,
  );
  const favorites = page.locator('.profile-favorites');
  await expect(favorites).toContainText('adventure');
  await expect(favorites).toContainText('rpg');
  await expect(favorites).toContainText('PC');
  await expect(favorites).toContainText('Switch');
});

test('mutes a player and hides their activity from the feed', async ({ page, request }) => {
  const viewer = await createVerifiedUser(request, 'muter');
  const peer = await createVerifiedUser(request, 'muted');
  const game = await ensureFixtureGame();
  const peerUser = await db.user.findUniqueOrThrow({ where: { email: peer.email } });
  const viewerUser = await db.user.findUniqueOrThrow({ where: { email: viewer.email } });
  const entry = await db.libraryEntry.create({
    data: { userId: peerUser.id, gameId: game.id, status: 'PLAYING', visibility: 'PUBLIC' },
  });
  await db.activityEvent.create({
    data: {
      userId: peerUser.id,
      entryId: entry.id,
      kind: 'GAME_STARTED',
      visibility: 'PUBLIC',
      data: {},
    },
  });
  await db.follow.create({
    data: { followerId: viewerUser.id, followedId: peerUser.id, status: 'ACCEPTED' },
  });

  await signIn(page, viewer);
  await page.goto('/feed');
  await expect(page.getByRole('link', { name: `@${peer.username}` })).toBeVisible();
  await page.goto(`/people/${peer.username}`);
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(page.getByText('You muted this player.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible();
  await page.goto('/feed');
  await expect(page.getByRole('link', { name: `@${peer.username}` })).toHaveCount(0);
});

test('private profile requests require the owner to accept', async ({ page, browser, request }) => {
  const owner = await createVerifiedUser(request, 'private');
  const requester = await createVerifiedUser(request, 'requester');
  await signIn(page, owner);
  await page.goto('/people#profile-settings');
  await page.getByRole('checkbox', { name: /Private profile/ }).check();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('checkbox', { name: /Private profile/ })).toBeChecked();

  const second = await openSession(browser, requester);
  await second.page.goto(`/people/${owner.username}`);
  await second.page.getByRole('button', { name: 'Request to follow' }).click();
  await expect(second.page.getByRole('button', { name: 'Requested' })).toBeVisible();

  await page.goto('/people');
  const requestRow = page.locator('.connection-row').filter({ hasText: requester.username });
  await expect(requestRow).toBeVisible();
  await requestRow.getByRole('button', { name: 'Accept' }).click();
  await expect(requestRow).toHaveCount(0);

  await second.page.reload();
  await expect(second.page.getByRole('button', { name: 'Following' })).toBeVisible();
  await second.context.close();
});

test('notification preferences gate new follower notifications', async ({
  page,
  browser,
  request,
}) => {
  const target = await createVerifiedUser(request, 'notify');
  const follower = await createVerifiedUser(request, 'follower');
  await signIn(page, target);
  await page.goto('/settings');
  const newFollowers = page.getByRole('checkbox', { name: 'New followers' });
  await expect(newFollowers).toBeChecked();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/notifications/preferences') &&
        response.request().method() === 'PATCH',
    ),
    newFollowers.click(),
  ]);
  await expect(newFollowers).not.toBeChecked();

  const second = await openSession(browser, follower);
  await second.page.goto(`/people/${target.username}`);
  await second.page.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(second.page.getByRole('button', { name: 'Following' })).toBeVisible();
  await page.goto('/notifications');
  await expect(page.getByText(`@${follower.username}`)).toHaveCount(0);

  await page.goto('/settings');
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/notifications/preferences') &&
        response.request().method() === 'PATCH',
    ),
    page.getByRole('checkbox', { name: 'New followers' }).click(),
  ]);
  await second.page.getByRole('button', { name: 'Following' }).click();
  await expect(second.page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
  await second.page.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(second.page.getByRole('button', { name: 'Following' })).toBeVisible();

  await page.goto('/notifications');
  await expect(page.getByText(`@${follower.username}`)).toBeVisible();
  await expect(page.getByText('started following you.')).toBeVisible();
  await second.context.close();
});

test('creates a collection, adds a game, and views the collection detail', async ({
  page,
  request,
}) => {
  const user = await createVerifiedUser(request, 'collection');
  await signIn(page, user);
  await page.goto('/collections');
  await page.getByLabel('Name', { exact: true }).fill('Cozy Rainy Days');
  await page.getByLabel(/Description/).fill('Games for slow evenings.');
  await page.getByRole('button', { name: 'Create collection' }).click();
  await expect(page.getByRole('link', { name: 'Cozy Rainy Days' })).toBeVisible();

  await page.goto(`/games/${rawgId}`);
  await page.getByLabel('Choose collection').selectOption({ label: 'Cozy Rainy Days' });
  await page.getByRole('button', { name: 'Add to collection' }).click();
  await expect(page.getByText('Added to collection.')).toBeVisible();

  await page.goto('/collections');
  await page.getByRole('link', { name: 'Cozy Rainy Days' }).first().click();
  await expect(page.getByRole('heading', { name: 'Cozy Rainy Days' })).toBeVisible();
  await expect(page.getByText('Test Cartridge').first()).toBeVisible();
});

test('review likes and comments reach the author', async ({ page, browser, request }) => {
  const author = await createVerifiedUser(request, 'author');
  const reader = await createVerifiedUser(request, 'reader');
  const body = `Social review ${runId} for the browser test.`;
  const commentBody = `Helpful review ${runId}.`;
  await signIn(page, author);
  await page.goto(`/games/${rawgId}`);
  await page.getByRole('button', { name: 'Add to wishlist' }).click();
  await page.getByLabel('Your review').fill(body);
  await page.getByRole('button', { name: 'Publish review' }).click();
  await expect(page.getByText(body, { exact: true })).toBeVisible();

  const second = await openSession(browser, reader);
  await second.page.goto(`/games/${rawgId}`);
  await expect(second.page.getByText(body, { exact: true })).toBeVisible();
  const review = second.page.locator('.review-item').filter({ hasText: body });
  await review.getByRole('button', { name: /Helpful/ }).click();
  await expect(review.getByRole('button', { name: 'Helpful · 1' })).toBeVisible();
  await review.getByRole('button', { name: /Comments · 0/ }).click();
  await review.getByLabel('Add a comment').fill(commentBody);
  await review.getByRole('button', { name: 'Post comment' }).click();
  await expect(review.getByText(commentBody, { exact: true })).toBeVisible();

  await page.goto('/notifications');
  await expect(page.getByText(`@${reader.username}`).first()).toBeVisible();
  await expect(page.getByText('found your review helpful.')).toBeVisible();
  await expect(page.getByText('commented on your review.')).toBeVisible();
  await second.context.close();
});

test('changes the account password and enforces it on sign in', async ({ page, request }) => {
  const user = await createVerifiedUser(request, 'password');
  const newPassword = 'replacement-password-for-test';
  await signIn(page, user);
  await page.goto('/settings');
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password (min 12 chars)').fill(newPassword);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByRole('status')).toContainText('Password updated.');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Sign in', exact: true }),
  ).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Invalid email or password.')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My library.' })).toBeVisible();
});

test('deletes the account after password confirmation', async ({ page, request }) => {
  const user = await createVerifiedUser(request, 'delete');
  await signIn(page, user);
  await page.goto('/settings');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByLabel('Confirm with your password').fill(password);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Sign in', exact: true }),
  ).toBeVisible();
  await page.goto('/login');
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Invalid email or password.')).toBeVisible();
});
