import { TestBed } from '@angular/core/testing';

import { ApiError } from '../../core/api';
import { Notices } from '../../core/notices';
import { Screen, draft, guestPage, guests, household, invitation, wedding, weddingApi } from '../../testing';

const W = '/weddings/w1';
const approved = {
  ...invitation,
  status: 'approved',
  approved_by: 'asha',
  approved_at: '2026-12-01T00:00:00Z',
};

async function agree(screen: Screen): Promise<void> {
  TestBed.inject(Notices).reply(true);
  await screen.settle();
}

describe('the invitation', () => {
  it('marks AI words as unchecked until someone who reads them says so', async () => {
    const wording = { heading: 'Come along', message: 'We would love it.' };
    const api = weddingApi()
      .reply(`GET ${W}/ai/drafts`, [draft('wording', { wording })])
      .reply(`PUT ${W}/invitation`, { ...invitation, version: 3 });
    const screen = await Screen.open(`${W}/invitations`, api);
    await screen.click('Use these words');
    expect(screen.field('Heading in English').value).toBe('Come along');
    expect(screen.text).toContain('AI wrote these words.');
    await screen.click('Save invitation');
    expect(api.sent(`PUT ${W}/invitation`)?.body).toMatchObject({
      heading_en: 'Come along',
      unchecked_en: true,
      version: 2,
    });
  });

  it('approves exactly what was previewed', async () => {
    const api = weddingApi().reply(`POST ${W}/invitation/approve`, approved);
    const screen = await Screen.open(`${W}/invitations`, api);
    await screen.click('Approve invitation');
    expect(api.sent(`POST ${W}/invitation/approve`)).toBeUndefined();
    await agree(screen);
    expect(api.sent(`POST ${W}/invitation/approve`)?.body).toEqual({ fingerprint: 'f1' });
    expect(screen.text).toContain('Approved, and ready to share');
  });

  it('says what is left to do, asks for words, and keeps a newer version in view', async () => {
    const newer = { ...invitation, version: 9, heading_en: 'Their heading' };
    const api = weddingApi()
      .reply(`GET ${W}/invitation`, { ...invitation, to_do: ['Add your guests.'] })
      .reply(`POST ${W}/ai/drafts`, draft('translate', { status: 'pending', language: 'hi' }))
      .reply(`PUT ${W}/invitation`, new ApiError('Changed.', 409, newer));
    const screen = await Screen.open(`${W}/invitations`, api);
    expect(screen.text).toContain('Add your guests.');
    expect(() => screen.button('Approve invitation')).toThrow();
    await screen.click('Translate from English');
    expect(api.sent(`POST ${W}/ai/drafts`)?.body).toEqual({ kind: 'translate', language: 'hi' });
    await screen.fill('Heading in English', 'My heading');
    await screen.submit();
    expect(screen.text).toContain('Their heading');
    await screen.click('Save mine instead');
    expect(api.sent(`PUT ${W}/invitation`)?.body).toMatchObject({ heading_en: 'My heading', version: 9 });
  });
});

describe('the guest list', () => {
  it('shows a contributor totals and nothing else', async () => {
    const api = weddingApi().reply(`GET ${W}`, { ...wedding, my_role: 'contributor' });
    const screen = await Screen.open(`${W}/guests`, api);
    expect(screen.text).toContain('3 people in 1 household');
    expect(api.sent(`GET ${W}/guests`)).toBeUndefined();
    expect(api.sent(`GET ${W}/invitation`)).toBeUndefined();
  });

  it('shares with one household after another, and only marks what someone sent', async () => {
    const [rao, lin] = [household('Rao'), household('Lin')];
    const link = { url: 'https://x.test/i#s', message: 'Dear Rao', whatsapp_url: 'https://wa.me/?text=Dear' };
    const after = guests({ ...rao, status: 'shared', shared_at: '2026-12-01T00:00:00Z' }, lin);
    const api = weddingApi()
      .reply(`GET ${W}/invitation`, approved)
      .reply(`GET ${W}/guests`, guests(rao, lin))
      .reply(`POST ${W}/guests/Rao/link`, link)
      .reply(`POST ${W}/guests/Rao/shared`, after)
      .reply(`POST ${W}/guests/Lin/link`, new ApiError('Again?', 409, null, 'already_shared'));
    const screen = await Screen.open(`${W}/guests`, api);
    await screen.click('Share with the next household');
    expect(screen.button('Open WhatsApp').getAttribute('href')).toBe('https://wa.me/?text=Dear');
    expect(() => screen.button('Yes, mark as shared')).toThrow();
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
    await screen.click('Copy message');
    vi.unstubAllGlobals();
    expect(api.sent(`POST ${W}/guests/Rao/shared`)).toBeUndefined();
    await screen.click('Yes, mark as shared');
    expect(screen.text).toContain('Share with The Lin family');
    expect(screen.text).toContain('Share it again?');
    api.reply(`POST ${W}/guests/Lin/link`, link);
    await screen.click('Share again');
    expect(api.sent(`POST ${W}/guests/Lin/link`)?.body).toEqual({ again: true });
  });

  it('adds and changes households and groups', async () => {
    const list = guests(household('Rao'));
    const api = weddingApi()
      .reply(`POST ${W}/guests`, list)
      .reply(`PUT ${W}/guests/Rao`, list)
      .reply(`DELETE ${W}/guests/Rao`, guests())
      .reply(`POST ${W}/guest-groups`, list)
      .reply(`PUT ${W}/guest-groups/g1`, list)
      .reply(`DELETE ${W}/guest-groups/g1`, list);
    const screen = await Screen.open(`${W}/guests`, api);
    await screen.click('Add household');
    await screen.fill('Household name', 'The Lin family');
    await screen.tick('Choose events for this household alone');
    await screen.tick('Event e1');
    await screen.submit();
    expect(api.sent(`POST ${W}/guests`)?.body).toMatchObject({
      name: 'The Lin family',
      adults: 2,
      event_ids: ['e1'],
      group_id: null,
    });
    await screen.click('Change The Rao family');
    await screen.fill('WhatsApp number', '+44 20 7946 0000');
    await screen.submit();
    expect(api.sent(`PUT ${W}/guests/Rao`)?.body).toMatchObject({
      phone: '+44 20 7946 0000',
      event_ids: null,
    });
    await screen.click('Add group');
    await screen.fill('Group name', 'Neighbours');
    await screen.submit();
    expect(api.sent(`POST ${W}/guest-groups`)?.body).toEqual({ name: 'Neighbours', event_ids: [] });
    await screen.click('Friends');
    await screen.tick('Event e1');
    await screen.submit();
    expect(api.sent(`PUT ${W}/guest-groups/g1`)?.body).toEqual({ name: 'Friends', event_ids: [] });
    await screen.click('Friends');
    await screen.click('Delete, and keep its households');
    expect(api.sent(`DELETE ${W}/guest-groups/g1`)).toBeDefined();
    await screen.click('Change The Rao family');
    await screen.click('Delete', screen.root.querySelector('dialog') ?? undefined);
    await agree(screen);
    expect(api.sent(`DELETE ${W}/guests/Rao`)).toBeDefined();
  });

  it('shows a file before adding it', async () => {
    const row = {
      line: 2,
      name: 'Rao',
      adults: 2,
      children: 0,
      group: '',
      language: 'en',
      phone: '',
      problems: [],
      duplicate: true,
    };
    const api = weddingApi()
      .reply(`POST ${W}/guests/import/preview`, {
        rows: [row, { ...row, line: 3, name: '', problems: ["There's no name."], duplicate: false }],
        ready: 0,
        duplicates: 1,
        with_problems: 1,
      })
      .reply(`POST ${W}/guests/import`, { added: 1, guests: guests() });
    const screen = await Screen.open(`${W}/guests`, api);
    await screen.click('Add from a file');
    const input = screen.field('Your file');
    Object.defineProperty(input, 'files', { value: [{ text: () => Promise.resolve('name\nRao') }] });
    input.dispatchEvent(new Event('change'));
    await screen.settle();
    expect(screen.text).toContain('0 ready to add, 1 already on your list, 1 with problems');
    expect(screen.text).toContain("Line 3: There's no name.");
    await screen.tick('Add the ones already on your list too');
    await screen.click('Add 1 household');
    expect(api.sent(`POST ${W}/guests/import`)?.body).toEqual({
      text: 'name\nRao',
      country_code: '',
      include_duplicates: true,
    });
  });

  it('types in a reply, and looks after links', async () => {
    const reply = {
      answers: [{ event_id: 'e1', answer: 'yes', attending: 3 }],
      dietary: 'No nuts',
      access_needs: 'A ramp',
      note: 'See you!',
      entered_by: 'ben',
      replied_at: '2026-12-01T00:00:00Z',
    } as const;
    const each = household('Rao', {
      reply: { ...reply, answers: [...reply.answers] },
      status: 'replied',
      shared_at: '2026-12-01T00:00:00Z',
      out_of_date: true,
    });
    const list = guests(each, household('Lin', { status: 'shared' }));
    const api = weddingApi()
      .reply(`GET ${W}/guests`, list)
      .reply(`POST ${W}/guests/Rao/link/replace`, list)
      .reply(`DELETE ${W}/guests/Rao/link`, list)
      .reply(`DELETE ${W}/guests/Rao/shared`, list)
      .reply(`POST ${W}/guests/export`, { name: 'guests.csv', text: 'name' });
    const screen = await Screen.open(`${W}/guests`, api);
    expect(screen.text).toContain('Event e1: Yes, 3');
    expect(screen.text).toContain('Food: No nuts');
    expect(screen.text).toContain('Typed in by Ben');
    await screen.click('Change reply of The Rao family');
    await screen.click('Save reply');
    expect(api.sent(`PUT ${W}/guests/Rao/reply`)?.body).toMatchObject({
      dietary: 'No nuts',
      answers: reply.answers,
    });
    await screen.click('Make a new link');
    await agree(screen);
    expect(api.sent(`POST ${W}/guests/Rao/link/replace`)).toBeDefined();
    await screen.click('Turn link off');
    await agree(screen);
    expect(api.sent(`DELETE ${W}/guests/Rao/link`)).toBeDefined();
    await screen.click("I didn't send it");
    expect(api.sent(`DELETE ${W}/guests/Rao/shared`)).toBeDefined();
    await screen.fill('Status', 'Sent older details');
    expect(screen.text).not.toContain('The Lin family');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }),
    );
    await screen.click('Delete the guest list');
    await agree(screen);
    expect(api.sent(`DELETE ${W}/guests`)).toBeDefined();
    await screen.click('Download list');
    await agree(screen);
    expect(api.sent(`POST ${W}/guests/export`)).toBeDefined();
  });
});

describe('what a household sees', () => {
  it('replies in its own language, and can change the reply', async () => {
    const page = guestPage({ language: 'hi' });
    const reply = {
      answers: [{ event_id: 'e1', answer: 'yes', attending: 2 }],
      dietary: '',
      access_needs: '',
      note: '',
      entered_by: null,
      replied_at: '2026-12-01T00:00:00Z',
    };
    const api = weddingApi()
      .reply('POST /rsvp/open', page)
      .reply('POST /rsvp/reply', { ...page, reply });
    const screen = await Screen.open('/i#secret', api);
    expect(screen.text).toContain('आप सादर आमंत्रित हैं।');
    await screen.click('English');
    expect(screen.text).toContain('Dear The Rao family');
    await screen.submit();
    expect(screen.text).toContain('Choose an answer for at least one event.');
    await screen.tick('Yes');
    await screen.fill('How many of you?', '2');
    await screen.fill('Food needs', 'No nuts');
    await screen.submit();
    expect(api.sent('POST /rsvp/reply')?.body).toEqual({
      token: 'secret',
      answers: [{ event_id: 'e1', answer: 'yes', attending: 2 }],
      dietary: 'No nuts',
      access_needs: '',
      note: '',
    });
    expect(screen.text).toContain('Thank you! We have your reply.');
    expect(screen.text).toContain('2 coming');
    await screen.click('Change our reply');
    await screen.tick('No');
    api.reply('POST /rsvp/reply', new ApiError('Replies have closed.', 409, null, 'replies_closed'));
    await screen.submit();
    expect(screen.text).toContain('Replies have closed.');
  });

  it('explains closed replies, and links that are cut off or turned off', async () => {
    const api = weddingApi().reply('POST /rsvp/open', guestPage({ can_reply: false }));
    expect((await Screen.open('/i#secret', api)).text).toContain('please call the family');
    TestBed.resetTestingModule();
    expect((await Screen.open('/i', api)).text).toContain('This link is incomplete');
    TestBed.resetTestingModule();
    api.reply('POST /rsvp/open', new Error('This link has been turned off.'));
    expect((await Screen.open('/i#secret', api)).text).toContain('This link has been turned off.');
  });
});

describe('what an elder sees', () => {
  it('asks how their family did it before showing what the family has', async () => {
    const asked = {
      id: 'a',
      name: 'Ceremony a',
      other_names: ['Dawn'],
      details: [{ kind: 'meaning', state: 'suggestion', text: 'An AI guess.', question: '' }],
      answered: null,
    };
    const page = { wedding_name: 'Asha & Dev', reviewer_name: 'Nani', language: 'en', ceremonies: [asked] };
    const api = weddingApi().reply('POST /reviews/open', page);
    const screen = await Screen.open('/review#secret', api);
    expect(screen.text).not.toContain('An AI guess.');
    await screen.click('How was this done in your family?');
    expect(screen.text).not.toContain('An AI guess.');
    await screen.fill('How was this done in your family?', 'We sang.');
    await screen.click('Show what the family has so far');
    expect(screen.text).toContain('An AI guess.');
    expect(screen.text).toContain('Not confirmed yet');
    await screen.tick('We do it differently');
    await screen.fill('What would you change or add?', 'At noon');
    await screen.submit();
    expect(api.sent('POST /reviews/answer')?.body).toEqual({
      token: 'secret',
      ceremony_id: 'a',
      answer: 'different',
      how_done: 'We sang.',
      note: 'At noon',
      may_name: false,
    });
    expect(screen.text).toContain("That's everything.");
    await screen.click('हिन्दी');
    expect(screen.text).toContain('नमस्ते, Nani');
  });
});
