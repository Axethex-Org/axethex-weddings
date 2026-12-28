import { type Family, approve, expect, expectAccessible, fill, shot, test } from './support';

const PAGES = [
  '',
  '/edit',
  '/traditions',
  '/calendar',
  '/people',
  '/preparations',
  '/print',
  '/invitations',
  '/guests',
];
const SIZES = [
  { width: 360, height: 780 },
  { width: 1280, height: 900 },
];

async function links(family: Family): Promise<string[]> {
  const { asha, path } = family;
  const { households } = await asha.api<{ households: { id: string }[] }>('GET', `${path}/guests`);
  const guest = await asha.api<{ url: string }>('POST', `${path}/guests/${households[0]?.id}/link`, {});
  const ceremonies = await asha.api<{ id: string }[]>('GET', `${path}/ceremonies`);
  const { token } = await asha.api<{ token: string }>('POST', `${path}/review-requests`, {
    reviewer_name: 'Nani',
    language: 'hi',
    ceremony_ids: ceremonies.map((each) => each.id),
  });
  return [guest.url, `/review#${token}`];
}

test('every page passes the accessibility scan and fits a phone', async ({ family }) => {
  test.setTimeout(120_000);
  await fill(family);
  await approve(family);
  const { page } = family.asha;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const addresses = [
    ...PAGES.map((each) => family.path + each),
    '/weddings',
    '/weddings/new',
    '/profile',
    '/notifications',
    '/about',
    ...(await links(family)),
  ];
  for (const [number, address] of addresses.entries()) {
    await page.goto(address);
    await expect(page.locator('h1').first()).toBeAttached();
    await expect(page.getByText('Loading', { exact: true })).toHaveCount(0);
    for (const size of SIZES) {
      await page.setViewportSize(size);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect.soft(overflow, `${address} at ${size.width}`).toBeLessThanOrEqual(0);
      await shot(page, `${number}-${size.width}`);
    }

    await test.step(address, () => expectAccessible(page));
  }
});

test('the pages before signing in pass the scan too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const address of ['/', '/sign-in', '/sign-up', '/i', '/review', '/no-such-page']) {
    await page.goto(address);
    await expect(page.locator('h1').first()).toBeAttached();
    await shot(page, `out${address.replaceAll('/', '-')}`);
    await page.setViewportSize({ width: 360, height: 780 });
    await expectAccessible(page);
  }
});

test('the windows over a page, and AI suggestions, pass the scan', async ({ family }) => {
  test.setTimeout(90_000);
  await fill(family);
  await approve(family);
  const { page } = family.asha;
  const { path } = family;
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [address, button] of [
    ['/traditions', "Tell us about Asha's side"],
    ['/traditions', 'Ask an elder'],
    ['/calendar', 'Add event'],
    ['/calendar', 'Write down a date'],
    ['/people', 'Invite relatives'],
    ['/preparations', 'Add task'],
    ['/guests', 'Add household'],
    ['/guests', 'Add from a file'],
    ['/guests', 'Share with the next household'],
    ['/guests', 'Enter reply of The Rao family'],
  ] as const) {
    await page.goto(path + address);
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await test.step(button, () => expectAccessible(page));
  }

  await page.goto(`${path}/traditions`);
  await page.getByRole('button', { name: 'Suggest ceremonies' }).click();
  await expect(page.getByRole('heading', { name: 'Suggestions for your family' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Include Example ceremony C' }).click();
  await page.getByRole('button', { name: /^Example ceremony C/ }).click();
  await expect(page.getByRole('button', { name: 'Confirm What it means' })).toBeVisible();
  await expectAccessible(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, 'suggestions');
});
