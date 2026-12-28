import { randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import { type APIRequestContext, type Browser, type Page, test as base, expect } from '@playwright/test';

const STANDINS = 'http://127.0.0.1:8131';
const SITE = 'http://127.0.0.1:8130';
const PASSWORD = 'correct horse battery';

interface Email {
  to: string;
  kind: string;
  url: string;
}

/** Return the newest link sent to an address, from the stand-in for email. */
export async function emailedLink(request: APIRequestContext, to: string, kind: string): Promise<string> {
  let link = '';
  await expect(async () => {
    const emails = (await (await request.get(`${STANDINS}/outbox.json`)).json()) as Email[];
    link = emails.findLast((each) => each.to === to && each.kind === kind)?.url ?? '';
    expect(link).toBeTruthy();
  }).toPass();
  return link;
}

/** Someone with an account, their own browser, and a quick way to set things up. */
export class Person {
  constructor(
    readonly name: string,
    readonly email: string,
    readonly id: string,
    readonly page: Page,
    private readonly request: APIRequestContext,
    private readonly token: string,
  ) {}

  /** Send a request as this person. */
  async api<T>(method: string, path: string, data?: unknown): Promise<T> {
    const headers = { Authorization: `Bearer ${this.token}`, 'Idempotency-Key': randomUUID() };
    const reply = await this.request.fetch(`/api/v1${path}`, { method, headers, data });
    expect(reply.ok(), `${method} ${path}: ${await reply.text()}`).toBe(true);
    return (reply.status() === 204 ? undefined : await reply.json()) as T;
  }

  async status(method: string, path: string, data?: unknown): Promise<number> {
    const headers = { Authorization: `Bearer ${this.token}` };
    return (await this.request.fetch(`/api/v1${path}`, { method, headers, data })).status();
  }
}

async function person(browser: Browser, request: APIRequestContext, name: string): Promise<Person> {
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;
  const auth = `${STANDINS}/auth/v1`;
  await request.post(`${auth}/signup?redirect_to=${encodeURIComponent(SITE)}/weddings`, {
    data: { email, password: PASSWORD, data: { display_name: name } },
  });
  const secret = new URLSearchParams(new URL(await emailedLink(request, email, 'signup')).hash.slice(1));
  await request.post(`${auth}/verify`, {
    data: { token_hash: secret.get('token_hash'), type: secret.get('type') },
  });
  const data = { email, password: PASSWORD };
  const session = (await (await request.post(`${auth}/token?grant_type=password`, { data })).json()) as {
    access_token: string;
    user: { id: string };
  };
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript((kept) => {
    if (sessionStorage.getItem('started')) return;
    sessionStorage.setItem('started', 'yes');
    localStorage.setItem('axethex-weddings-session', kept);
  }, JSON.stringify(session));
  return new Person(name, email, session.user.id, await context.newPage(), request, session.access_token);
}

/** A wedding with an organiser, a coordinator and a contributor. */
export interface Family {
  readonly path: string;
  readonly asha: Person;
  readonly ben: Person;
  readonly chen: Person;
}

interface Fixtures {
  someone: (name: string) => Promise<Person>;
  family: Family;
}

export const test = base.extend<Fixtures>({
  someone: async ({ browser, request }, use) => {
    const made: Person[] = [];
    await use(async (name) => {
      const each = await person(browser, request, name);
      made.push(each);
      return each;
    });
    await Promise.all(made.map((each) => each.page.context().close()));
  },
  family: async ({ someone }, use) => {
    const [asha, ben, chen] = await Promise.all([someone('Asha'), someone('Ben'), someone('Chen')]);
    const wedding = await asha.api<{ id: string }>('POST', '/weddings', {
      partner_one: 'Asha',
      partner_two: 'Dev',
      adults_agree: true,
      date_kind: 'range',
      start_date: '2027-11-19',
      end_date: '2027-11-21',
      locations: ['Example Town'],
    });
    const path = `/weddings/${wedding.id}`;
    for (const [each, role] of [
      [ben, 'coordinator'],
      [chen, 'contributor'],
    ] as const) {
      const { token } = await asha.api<{ token: string }>('POST', `${path}/member-invitations`, { role });
      await each.api('POST', '/member-invitations/accept', { token });
    }
    await use({ path, asha, ben, chen });
  },
});

export { expect } from '@playwright/test';
export { PASSWORD };

/** Check a page against WCAG 2.2 AA, as far as a scan can. */
export async function expectAccessible(page: Page): Promise<void> {
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
  const found = violations.map(({ id, help, nodes }) => ({
    id,
    help,
    where: nodes.map((node) => node.html),
  }));
  expect.soft(found, page.url()).toEqual([]);
}

/** Fill a wedding with invented ceremonies, events, people and guests. */
export async function fill({ path, asha }: Family): Promise<void> {
  const ids: string[] = [];
  for (const [index, letter] of ['A', 'B'].entries()) {
    const ceremony = await asha.api<{ id: string }>('POST', `${path}/ceremonies`, {
      name: `Example ceremony ${letter}`,
    });
    await asha.api('POST', `${path}/ceremonies/${ceremony.id}/details`, {
      kind: 'materials',
      text: 'What Nani told us to bring.',
      told_by: 'Nani',
    });
    const { events } = await asha.api<{ events: { id: string; title: string }[] }>('POST', `${path}/events`, {
      title: `Example ceremony ${letter}`,
      ceremony_id: ceremony.id,
      date: `2027-11-${19 + index}`,
      start_time: '18:30',
      place: 'Example Hall',
      address: '1 Example Road',
      status: 'confirmed',
      time_zone: 'Asia/Kolkata',
    });
    ids.push(events.find((each) => each.title.endsWith(letter))?.id ?? '');
    await asha.api('POST', `${path}/items`, { ceremony_id: ceremony.id, title: 'A brass lamp' });
    await asha.api('POST', `${path}/roles`, { ceremony_id: ceremony.id, role: 'Tells the story' });
  }
  await asha.api('POST', `${path}/people`, { name: 'Meera', relationship: 'Mausi' });
  await asha.api('POST', `${path}/tasks`, {
    title: 'Book the hall',
    due_date: '2027-06-01',
    owners: [asha.id],
  });
  const { groups } = await asha.api<{ groups: { id: string }[] }>('POST', `${path}/guest-groups`, {
    name: 'Friends',
    event_ids: ids,
  });
  for (const [name, language] of [
    ['The Rao family', 'en'],
    ['Lin and family', 'hi'],
  ]) {
    await asha.api('POST', `${path}/guests`, {
      name,
      language,
      adults: 2,
      children: 1,
      group_id: groups[0]?.id,
      phone: '+91 98765 43210',
    });
  }
}

/** Write an invitation and approve it. */
export async function approve({ path, asha }: Family): Promise<void> {
  await asha.api('PUT', `${path}/invitation`, {
    version: 0,
    design: 'garland',
    colour: 'rose',
    language: 'both',
    heading_en: 'Together with our families',
    message_en: 'Please join us as we celebrate.',
    heading_hi: 'हमारे परिवारों के साथ',
    message_hi: 'कृपया हमारी खुशी में शामिल हों।',
    hosts: 'With love from both families',
    reply_by: '2027-10-31',
  });
  const { fingerprint } = await asha.api<{ fingerprint: string }>('GET', `${path}/invitation`);
  await asha.api('POST', `${path}/invitation/approve`, { fingerprint });
}

/** Keep a picture of a page, to look at. Set SHOTS to a folder. */
export async function shot(page: Page, name: string): Promise<void> {
  const folder = process.env['SHOTS'];
  if (folder) await page.screenshot({ path: `${folder}/${name}.png`, fullPage: true });
}
