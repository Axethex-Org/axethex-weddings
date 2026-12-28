import { type Page } from '@playwright/test';

import { approve, expect, fill, test } from './support';

/** Read where a link goes without leaving the test's computer. */
async function whatsapp(page: Page): Promise<string> {
  const link = page.getByRole('link', { name: 'Open WhatsApp' });
  const href = (await link.getAttribute('href')) ?? '';
  await page.context().route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp' }));
  const [opened] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await opened.close();
  return href;
}

function guestLink(whatsappUrl: string): string {
  const message = new URL(whatsappUrl).searchParams.get('text') ?? '';
  return /http\S+\/i#\S+/.exec(message)?.[0] ?? '';
}

test('two coordinators, an elder and three households, from the first name to the last reply', async ({
  someone,
  browser,
}) => {
  test.setTimeout(150_000);
  const [mira, ravi] = await Promise.all([someone('Mira'), someone('Ravi')]);
  const { page } = mira;

  await test.step('create the wedding', async () => {
    await page.goto('/weddings/new');
    await page.getByLabel("One partner's name").fill('Mira');
    await page.getByLabel("The other partner's name").fill('Kabir');
    await page.getByRole('button', { name: 'Create wedding' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByLabel(/Both partners are adults/).check();
    await page.getByRole('button', { name: 'Create wedding' }).click();
    await expect(page.getByText('Mira & Kabir').first()).toBeVisible();
  });

  const wedding = page.url().replace(/\/$/, '');

  await test.step('bring in a second coordinator', async () => {
    await page.getByRole('navigation', { name: 'Wedding' }).getByRole('link', { name: 'People' }).click();
    await page.getByRole('button', { name: 'Invite relatives' }).click();
    await page.getByRole('radio', { name: /Coordinator/ }).check();
    await page.getByRole('button', { name: 'Create a link' }).click();
    const link = await page.getByLabel('Invitation link').inputValue();
    await page.getByRole('button', { name: 'Close' }).click();
    await ravi.page.goto(link);
    await ravi.page.getByRole('button', { name: 'Join this wedding' }).click();
    await expect(ravi.page.getByText("Welcome to the family's plan.")).toBeVisible();
  });

  await test.step('explore traditions, including one the assistant does not know', async () => {
    await page.goto(`${wedding}/traditions`);
    await page.getByRole('button', { name: "Tell us about Mira's side" }).click();
    await page.getByLabel('Ceremonies you already know by name').fill('Invented evening');
    await page.getByRole('dialog').getByRole('button', { name: /Save/ }).click();
    await page.getByLabel('What would you like?').fill('Something small');
    await page.getByRole('button', { name: 'Suggest ceremonies' }).click();
    await page.getByRole('button', { name: 'Include Example ceremony A' }).click();
    await page.getByRole('button', { name: 'Include Invented evening' }).click();
    await expect(page.getByRole('button', { name: /^Invented evening/ })).toBeVisible();
  });

  await test.step('answer a placeholder, and confirm a suggestion', async () => {
    await page.getByRole('button', { name: /^Invented evening/ }).click();
    await page.getByRole('button', { name: 'Answer What it means' }).click();
    await page.getByRole('button', { name: "It's a meal together" }).click();
    await page.getByRole('button', { name: 'Save and confirm' }).click();
    await expect(page.getByText('Confirmed by you')).toBeVisible();
    await page.getByRole('button', { name: /^Example ceremony A/ }).click();
    await page.getByRole('button', { name: 'Confirm What it means' }).click();
    await expect(page.getByText('Confirmed by you')).toHaveCount(2);
  });

  await test.step('ask an elder, who is asked before being shown anything', async () => {
    await page.getByRole('button', { name: 'Ask an elder' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Who are you asking?').fill('Nani');
    for (const box of await dialog.getByRole('checkbox').all()) await box.check();
    await dialog.getByRole('button', { name: 'Make their link' }).click();
    const link = await dialog.getByLabel('Their link').inputValue();
    await dialog.getByRole('button', { name: 'Close' }).click();

    const phone = await (await browser.newContext({ viewport: { width: 360, height: 780 } })).newPage();
    await phone.goto(/http\S+/.exec(link)?.[0] ?? '');
    await phone.getByRole('button', { name: 'How was this done in your family?' }).first().click();
    await expect(phone.getByText('What the family has so far', { exact: true })).toHaveCount(0);
    await phone.getByLabel('How was this done in your family?').fill('We sang until midnight.');
    await phone.getByRole('button', { name: 'Show what the family has so far' }).click();
    await phone.getByRole('radio', { name: 'We do it differently' }).check();
    await phone.getByRole('button', { name: 'Send my answer' }).click();
    await expect(phone.getByText('Thank you. The family has your answer.')).toBeVisible();
    await phone.context().close();
    await expect(page.getByText(/We sang until midnight/)).toBeVisible({ timeout: 15_000 });
  });

  await test.step('build the calendar', async () => {
    await page.goto(`${wedding}/calendar`);
    for (const [index, name] of ['Example ceremony A', 'Invented evening'].entries()) {
      await page.getByRole('button', { name: `Choose when for ${name}` }).click();
      await expect(page.getByLabel('Title')).toHaveValue(name);
      await page.getByLabel('Date', { exact: true }).fill(`2027-11-${19 + index}`);
      await page.getByLabel('Starts').fill('18:00');
      await page.getByLabel('Place').fill('Example Hall');
      await page.getByLabel(/The family has agreed/).check();
      await page.getByRole('button', { name: 'Save event' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await expect(page.getByText('Confirmed', { exact: true })).toHaveCount(2);
  });

  await test.step('organise people and preparations', async () => {
    await page.goto(`${wedding}/people`);
    await page.getByRole('button', { name: 'Add someone' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Meera');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await page.goto(`${wedding}/preparations`);
    await page.getByRole('button', { name: 'Tells the story' }).click();
    await page.getByLabel('Who takes the role Tells the story').selectOption('Meera');
    await page.getByRole('button', { name: 'Confirm Tells the story' }).click();
    await expect(page.getByText('Confirmed: Meera')).toBeVisible();
    await page.getByRole('button', { name: 'A lamp' }).click();
    await page.getByRole('checkbox', { name: 'A lamp' }).check();
    await page.getByRole('button', { name: 'Add task' }).click();
    await page.getByLabel('What needs doing?').fill('Book the hall');
    await page.getByRole('checkbox', { name: 'Ravi' }).check();
    await page.getByRole('button', { name: 'Save task' }).click();
    await expect(page.getByText('Ravi', { exact: true }).last()).toBeVisible();
  });

  await test.step('add a group and three households', async () => {
    await ravi.page.goto(`${wedding}/guests`);
    const { page: other } = ravi;
    await other.getByRole('button', { name: 'Add group' }).click();
    await other.getByLabel('Group name').fill('Close family');
    await other.getByRole('checkbox', { name: 'Example ceremony A' }).check();
    await other.getByRole('button', { name: 'Save group' }).click();
    await other.getByRole('button', { name: 'Add from a file' }).click();
    await other.getByLabel('Your file').setInputFiles({
      name: 'guests.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'name,adults,children,group,phone\nThe Rao family,2,1,Close family,+919876543210\nThe Lin family,1,0,Close family,\n,3,0,,\n',
      ),
    });
    await expect(other.getByText('2 ready to add, 1 with problems')).toBeVisible();
    await other.getByRole('button', { name: 'Add 2 households' }).click();
    await other.getByRole('button', { name: 'Add household' }).click();
    await other.getByLabel('Household name').fill('The Diaz family');
    await other.getByLabel(/Choose events for this household alone/).check();
    await other.getByRole('checkbox', { name: 'Invented evening' }).check();
    await other.getByRole('button', { name: 'Save household' }).click();
    await expect(other.getByRole('heading', { name: 'The Diaz family' })).toBeVisible();
  });

  await test.step('write the invitation with help, check the words, and approve it', async () => {
    await page.goto(`${wedding}/invitations`);
    await page.getByRole('button', { name: 'Suggest words' }).click();
    await page.getByRole('button', { name: 'Use these words' }).click();
    await page.getByRole('button', { name: 'Save invitation' }).click();
    await expect(page.getByText('Check the English words that AI wrote.')).toBeVisible();
    await page.getByLabel(/AI wrote these words/).click();
    await page.getByRole('button', { name: 'Save invitation' }).click();
    await page.getByRole('button', { name: 'Approve invitation' }).click();
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText('Approved, and ready to share')).toBeVisible();
  });

  const links: string[] = [];

  await test.step('share with each household in turn', async () => {
    await page.getByRole('link', { name: 'Share with guests' }).click();
    await page.getByRole('button', { name: 'Share with the next household' }).click();
    for (const name of ['The Diaz family', 'The Lin family', 'The Rao family']) {
      await expect(page.getByRole('heading', { name: `Share with ${name}` })).toBeVisible();
      links.push(guestLink(await whatsapp(page)));
      await page.getByRole('button', { name: 'Yes, mark as shared' }).click();
    }
    await expect(page.getByText('Everyone has been shared with')).toBeVisible();
    expect(new Set(links).size).toBe(3);
  });

  await test.step('households reply without an account, and see only their own events', async () => {
    const phone = await (await browser.newContext({ viewport: { width: 360, height: 780 } })).newPage();
    await phone.goto(links[2] ?? '');
    await expect(phone.getByText('Dear The Rao family')).toBeVisible();
    await expect(phone.getByText('Invented evening')).toHaveCount(0);
    await expect(phone.getByText('Lin family')).toHaveCount(0);
    await phone.getByRole('button', { name: 'Send reply' }).click();
    await expect(phone.getByText('Choose an answer for at least one event.')).toBeVisible();
    await phone.getByText('Yes', { exact: true }).click();
    await phone.getByLabel('How many of you?').selectOption('2');
    await phone.getByLabel(/Food needs/).fill('Vegetarian');
    await phone.getByRole('button', { name: 'Send reply' }).click();
    await expect(phone.getByText('Thank you! We have your reply.')).toBeVisible();

    await phone.goto('about:blank');
    await phone.goto(links[1] ?? '');
    await phone.getByText('No', { exact: true }).click();
    await phone.getByRole('button', { name: 'Send reply' }).click();
    await expect(phone.getByText('Not coming')).toBeVisible();
    await phone.context().close();
  });

  await test.step('a reply by phone is typed in, and the totals add up', async () => {
    await page.getByRole('button', { name: 'Enter reply of The Diaz family' }).click();
    await page.getByRole('dialog').getByText('Yes', { exact: true }).click();
    await page.getByRole('button', { name: 'Save reply' }).click();
    await expect(page.getByText('3 of 3 households have replied.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('1 yes · 0 not sure · 1 no · 0 waiting')).toBeVisible();
    await expect(page.getByText('Food: Vegetarian')).toBeVisible();
  });
});

test('changing an event after sharing needs a new approval, and shows who has older details', async ({
  family,
}) => {
  await fill(family);
  await approve(family);
  const { asha, path } = family;
  const { page } = asha;
  const { households } = await asha.api<{ households: { id: string }[] }>('GET', `${path}/guests`);
  const id = households[0]?.id ?? '';
  const { url } = await asha.api<{ url: string }>('POST', `${path}/guests/${id}/link`, {});
  await asha.api('POST', `${path}/guests/${id}/shared`);

  await page.goto(`${path}/calendar`);
  await page.getByRole('button', { name: 'Change Example ceremony A' }).click();
  await page.getByLabel('Place').fill('Another Hall');
  await page.getByRole('button', { name: 'Save event' }).click();
  await expect(page.getByText('1 household was sent different details.')).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Another Hall')).toHaveCount(0);
  await page.goto(`${path}/invitations`);
  await page.getByRole('button', { name: 'Approve invitation' }).click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('link', { name: 'Share with guests' }).click();
  await expect(page.getByText('Has older details')).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Another Hall').first()).toBeVisible();

  await page.goto(`${path}/guests`);
  await page.getByText('Link options').first().click();
  await page.getByRole('button', { name: 'Turn link off' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Turn link off' }).click();
  await expect(page.getByText('Link off', { exact: true })).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('This link has been turned off.')).toBeVisible();
});

test('a contributor sees how many are coming, and never who', async ({ family }) => {
  await fill(family);
  const { chen, path } = family;
  await chen.page.goto(`${path}/guests`);
  await expect(chen.page.getByText('6 people in 2 households')).toBeVisible();
  await expect(chen.page.getByText('Only the organiser and coordinators can see names')).toBeVisible();
  await expect(chen.page.getByText('The Rao family')).toHaveCount(0);
  for (const address of ['/guests', '/invitation'])
    expect(await chen.status('GET', path + address)).toBe(403);
});
