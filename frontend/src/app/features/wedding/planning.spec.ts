import { TestBed } from '@angular/core/testing';

import { ApiError } from '../../core/api';
import { Notices } from '../../core/notices';
import {
  Screen,
  calendar,
  ceremony,
  detail,
  draft,
  event,
  people,
  task,
  wedding,
  weddingApi,
} from '../../testing';

const W = '/weddings/w1';

async function agree(screen: Screen): Promise<void> {
  TestBed.inject(Notices).reply(true);
  await screen.settle();
}

describe('the wedding', () => {
  it('shows a countdown, the next step and what needs you', async () => {
    const screen = await Screen.open(W, weddingApi());
    expect(screen.text).toContain('300 days to go');
    expect(screen.text).toContain('Add your guests.');
  });

  it('keeps both versions when two people edit at once', async () => {
    const newer = { ...wedding, version: 4, locations: ['Another Town'] };
    const api = weddingApi().reply(`PUT ${W}`, new ApiError('Changed.', 409, newer));
    const screen = await Screen.open(`${W}/edit`, api);
    await screen.fill('Where', 'My Town');
    await screen.submit();
    expect(screen.text).toContain('Someone saved a newer version');
    expect(screen.text).toContain('Another Town');
    api.reply(`PUT ${W}`, newer);
    await screen.click('Save mine instead');
    expect(api.sent(`PUT ${W}`)?.body).toMatchObject({ version: 4, locations: ['My Town'] });
  });

  it('asks before deleting a wedding', async () => {
    const api = weddingApi();
    const screen = await Screen.open(`${W}/edit`, api);
    await screen.click('Delete wedding');
    expect(api.sent(`DELETE ${W}`)).toBeUndefined();
    await agree(screen);
    expect(api.sent(`DELETE ${W}`)).toBeDefined();
  });
});

describe('traditions', () => {
  it('sends only what a family typed, and includes what they choose', async () => {
    const explore = {
      summary: 'Some ideas.',
      questions: ['Which town?'],
      ceremonies: [
        {
          name: 'Invented dawn',
          other_names: [],
          side: 'both',
          why: 'It is small.',
          details: [detail('x'), detail('y', { state: 'to_confirm', text: '', question: 'At home?' })],
        },
      ],
    } as never;
    const api = weddingApi()
      .reply(`GET ${W}/ai/drafts`, [draft('explore', { explore })])
      .reply(
        `POST ${W}/ai/drafts`,
        draft('explore', { id: 'd2', status: 'failed', error: 'No answer this time.' }),
      )
      .reply(`POST ${W}/ai/drafts/d-explore/ceremonies`, draft('explore', { explore, decided: [0] }));
    const screen = await Screen.open(`${W}/traditions`, api);
    expect(screen.text).toContain('AI suggestion');
    expect(screen.text).toContain('At home?');
    expect(screen.text).toContain('20 AI requests left');
    await screen.click('Include Invented dawn');
    expect(api.sent(`POST ${W}/ai/drafts/d-explore/ceremonies`)?.body).toEqual({ index: 0, include: true });
    await screen.fill('What would you like?', 'Two days');
    await screen.submit();
    expect(api.sent(`POST ${W}/ai/drafts`)?.body).toMatchObject({
      kind: 'explore',
      note: 'Two days',
      search: false,
    });
    expect(screen.text).toContain('No answer this time.');
  });

  it('answers a placeholder and confirms a suggestion', async () => {
    const asked = detail('q', {
      state: 'to_confirm',
      text: '',
      question: 'Who begins?',
      options: ['An aunt'],
      kind: 'roles',
    });
    const one = ceremony('a', { details: [detail('m'), asked] });
    const api = weddingApi().reply(`GET ${W}/ceremonies`, [one]);
    const screen = await Screen.open(`${W}/traditions`, api);
    expect(screen.text).toContain('Questions to ask (1)');
    await screen.click('Ceremony a');
    await screen.click('Confirm What it means');
    expect(api.sent(`POST ${W}/ceremonies/a/details/m/confirm`)).toBeDefined();
    await screen.click('Answer Who takes part');
    await screen.click('An aunt');
    await screen.fill('Who told you', 'Nani');
    await screen.submit();
    expect(api.sent(`PUT ${W}/ceremonies/a/details/q`)?.body).toMatchObject({
      text: 'An aunt',
      told_by: 'Nani',
    });
  });

  it('writes down what each side says', async () => {
    const api = weddingApi().reply(
      `PUT ${W}/traditions/one`,
      weddingApi().replies.get(`GET ${W}/traditions`),
    );
    const screen = await Screen.open(`${W}/traditions`, api);
    await screen.click("Tell us about Asha's side");
    await screen.fill('Ceremonies you already know by name', 'Dawn, Dusk');
    await screen.submit();
    expect(api.sent(`PUT ${W}/traditions/one`)?.body).toMatchObject({
      known_ceremonies: ['Dawn', 'Dusk'],
      tradition: '',
    });
  });

  it('keeps what someone is typing when the page refreshes itself', async () => {
    const api = weddingApi();
    api.reply(`PUT ${W}/traditions/one`, api.replies.get(`GET ${W}/traditions`));
    const screen = await Screen.open(`${W}/traditions`, api);
    await screen.click("Tell us about Asha's side");
    await screen.fill('Ceremonies you already know by name', 'Dawn, Dusk');
    await screen.fill('Languages', 'Hindi');
    const before = api.calls.length;
    api.reply(`GET ${W}/revision`, { revision: 2 });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => {
      expect(api.calls.slice(before).some((call) => call.path === `${W}/traditions`)).toBe(true);
    });
    await screen.settle();
    await screen.submit();
    expect(api.sent(`PUT ${W}/traditions/one`)?.body).toMatchObject({
      known_ceremonies: ['Dawn', 'Dusk'],
      languages: 'Hindi',
    });
  });

  it('makes a link for an elder, and shows what they said beside the plan', async () => {
    const said = {
      id: 'r1',
      ceremony_id: 'a',
      reviewer_name: 'Nani',
      answer: 'different',
      how_done: 'We sang.',
      note: '',
      may_name: true,
      recorded_by: null,
      status: 'waiting',
      created_at: '2026-12-01T00:00:00Z',
    };
    const made = {
      id: 'l1',
      reviewer_name: 'Nani',
      language: 'hi',
      ceremony_ids: ['a'],
      created_at: '2026-12-01T00:00:00Z',
      expires_at: '2099-12-31T00:00:00Z',
      revoked_at: null,
      token: 'secret',
    };
    const api = weddingApi()
      .reply(`GET ${W}/reviews`, [said])
      .reply(`POST ${W}/review-requests`, made)
      .reply(`POST ${W}/reviews/r1/decision`, []);
    const screen = await Screen.open(`${W}/traditions`, api);
    await screen.click('Ceremony a');
    expect(screen.text).toContain('Nani: Our family does it differently');
    await screen.click('Use this');
    await screen.click('Use this version');
    expect(api.sent(`POST ${W}/reviews/r1/decision`)?.body).toMatchObject({ accept: true, text: 'We sang.' });
    await screen.click('Ask an elder');
    await screen.fill('Who are you asking?', 'Nani');
    if (!screen.field('Ceremony a').checked) await screen.tick('Ceremony a');
    await screen.click('Make their link');
    expect(screen.field('Their link').value).toContain('/review#secret');
  });
});

describe('one ceremony', () => {
  it('can be renamed, set aside, combined, reported and deleted', async () => {
    const api = weddingApi();
    const screen = await Screen.open(`${W}/traditions`, api);
    await screen.click('Ceremony a');
    await screen.click('Rename');
    await screen.fill("Your family's name for it", 'Our dawn');
    await screen.fill('Other names or spellings', 'Dawn, Daybreak');
    await screen.submit();
    expect(api.sent(`PUT ${W}/ceremonies/a`)?.body).toMatchObject({
      name: 'Our dawn',
      other_names: ['Dawn', 'Daybreak'],
      version: 1,
    });
    await screen.click('Combine');
    await screen.fill('Combine it with', 'Ceremony b');
    await screen.click('Combine them');
    expect(api.sent(`POST ${W}/ceremonies/a/combine`)?.body).toEqual({ into: 'b' });
    await screen.click('Report a problem');
    await screen.fill("What's the problem?", "It's hurtful or disrespectful");
    await screen.click('Send report');
    expect(api.sent(`POST ${W}/ceremonies/a/report`)?.body).toEqual({ reason: 'hurtful', words: '' });
    await screen.click('Not for us');
    expect(api.sent(`PUT ${W}/ceremonies/a`)?.body).toMatchObject({ status: 'skipped' });
    await screen.click('Rename');
    await screen.click('Delete ceremony');
    expect(api.sent(`DELETE ${W}/ceremonies/a`)).toBeUndefined();
    await agree(screen);
    expect(api.sent(`DELETE ${W}/ceremonies/a`)).toBeDefined();
  });

  it('takes a family note, an elder’s words from a call, and more ideas', async () => {
    const found = { details: [detail('n', { text: 'Another idea.' })] } as never;
    const api = weddingApi()
      .reply(`GET ${W}/ai/drafts`, [draft('ceremony', { ceremony_id: 'a', ceremony: found })])
      .reply(`POST ${W}/ai/drafts`, draft('ceremony', { id: 'd2', ceremony_id: 'a', status: 'pending' }));
    const screen = await Screen.open(`${W}/traditions`, api);
    await screen.click('Ceremony a');
    await screen.click('Add these');
    expect(api.sent(`POST ${W}/ai/drafts/d-ceremony/details`)).toBeDefined();
    await screen.click('Add a family note');
    await screen.fill('How your family does it', 'We sing.');
    await screen.submit();
    expect(api.sent(`POST ${W}/ceremonies/a/details`)?.body).toEqual({
      kind: 'other',
      text: 'We sing.',
      told_by: '',
    });
    await screen.click('Write down what an elder said');
    await screen.fill('Whose words are these?', 'Nani');
    await screen.fill('How was this done in their family?', 'At noon.');
    await screen.click('Save their words');
    expect(api.sent(`POST ${W}/ceremonies/a/reviews`)?.body).toMatchObject({
      reviewer_name: 'Nani',
      may_name: false,
    });
    await screen.click('Ask AI for more');
    expect(api.sent(`POST ${W}/ai/drafts`)?.body).toEqual({ kind: 'ceremony', ceremony_id: 'a' });
  });
});

describe('the calendar', () => {
  it('shows clashes, and saves an event', async () => {
    const api = weddingApi()
      .reply(`GET ${W}/calendar`, {
        ...calendar,
        events: [
          event('e1', { end_time: '20:00:00', notes: 'Bring keys', out_of_date: 1 }),
          event('e2', { date: null, start_time: null, status: 'draft' }),
        ],
        clashes: [{ kind: 'order', text: 'A comes before B.', event_ids: ['e1'] }],
        not_placed: ['a'],
      })
      .reply(`POST ${W}/events`, calendar);
    const screen = await Screen.open(`${W}/calendar`, api);
    expect(screen.text).toContain('A comes before B.');
    expect(screen.text).toContain('Date to be decided');
    expect(screen.text).toContain('1 household was sent different details.');
    await screen.click('Choose when for Ceremony a');
    await screen.tick('The family has agreed');
    await screen.click('Save event');
    expect(screen.text).toContain('Choose a date before you confirm it.');
    await screen.fill('Date', '2027-11-20');
    await screen.submit();
    expect(api.sent(`POST ${W}/events`)?.body).toMatchObject({
      title: 'Ceremony a',
      ceremony_id: 'a',
      date: '2027-11-20',
      start_time: null,
      time_zone: 'Asia/Kolkata',
      status: 'confirmed',
    });
  });

  it('changes the order, and what comes first', async () => {
    const api = weddingApi();
    const screen = await Screen.open(`${W}/calendar`, api);
    await screen.click('Move Ceremony a down');
    expect(api.sent(`PUT ${W}/ceremonies/order`)?.body).toEqual({ ceremony_ids: ['b', 'a'] });
    await screen.click('Comes after… for Ceremony b');
    await screen.tick('Ceremony a');
    await screen.click('Save');
    expect(api.sent(`PUT ${W}/ceremonies/b/after`)?.body).toEqual({ ceremony_ids: ['a'] });
  });

  it('writes down an advised date without judging it, and deletes an event after asking', async () => {
    const api = weddingApi()
      .reply(`POST ${W}/advised-dates`, calendar)
      .reply(`DELETE ${W}/events/e1`, calendar);
    const screen = await Screen.open(`${W}/calendar`, api);
    await screen.click('Write down a date');
    await screen.fill('What did they say?', 'The 19th, after noon');
    await screen.fill('Who advised it?', 'Pandit ji');
    await screen.submit();
    expect(api.sent(`POST ${W}/advised-dates`)?.body).toMatchObject({ advised: 'The 19th, after noon' });
    await screen.click('Change Event e1');
    await screen.click('Delete');
    expect(api.sent(`DELETE ${W}/events/e1`)).toBeUndefined();
    await agree(screen);
    expect(api.sent(`DELETE ${W}/events/e1`)).toBeDefined();
  });
});

describe('people', () => {
  it('invites, changes roles and hands over, asking first where it matters', async () => {
    const api = weddingApi().reply(`POST ${W}/member-invitations`, {
      id: 'i1',
      role: 'contributor',
      email: null,
      token: 'secret',
      created_at: '2026-12-01T00:00:00Z',
      expires_at: '2026-12-15T00:00:00Z',
    });
    const screen = await Screen.open(`${W}/people`, api);
    await screen.click('Make coordinator: Chen');
    expect(api.sent(`PUT ${W}/members/chen/role`)).toBeUndefined();
    await agree(screen);
    expect(api.sent(`PUT ${W}/members/chen/role`)?.body).toEqual({ role: 'coordinator' });
    await screen.click('Make contributor: Ben');
    expect(api.sent(`PUT ${W}/members/ben/role`)?.body).toEqual({ role: 'contributor' });
    await screen.click('Hand over to Ben');
    await agree(screen);
    expect(api.sent(`POST ${W}/handover`)?.body).toEqual({ user_id: 'ben' });
    await screen.click('Remove Chen');
    await agree(screen);
    expect(api.sent(`DELETE ${W}/members/chen`)).toBeDefined();
    await screen.fill('Tell everyone who is planning', 'We have a hall!');
    await screen.submit();
    expect(api.sent(`POST ${W}/announcements`)?.body).toEqual({ text: 'We have a hall!' });
    await screen.click('Invite relatives');
    await screen.click('Create a link');
    expect(screen.field('Invitation link').value).toContain('/join#secret');
  });

  it('adds, changes and removes someone who takes part, and lets a contributor leave', async () => {
    const meera = { id: 'm', name: 'Meera', relationship: 'Mausi', notes: '' };
    const all = { people: [meera], roles: [], items: [] };
    const api = weddingApi()
      .reply(`GET ${W}/preparations`, all)
      .reply(`POST ${W}/people`, all)
      .reply(`PUT ${W}/people/m`, all)
      .reply(`DELETE ${W}/people/m`, { ...all, people: [] });
    const screen = await Screen.open(`${W}/people`, api);
    await screen.click('Add someone');
    await screen.fill('Name', 'Meera');
    await screen.submit();
    expect(api.sent(`POST ${W}/people`)?.body).toMatchObject({ name: 'Meera' });
    await screen.click('Change Meera');
    await screen.fill('Notes', 'Arrives early');
    await screen.submit();
    expect(api.sent(`PUT ${W}/people/m`)?.body).toMatchObject({ notes: 'Arrives early' });
    await screen.click('Change Meera');
    await screen.click('Remove', screen.root.querySelector('dialog') ?? undefined);
    expect(api.sent(`DELETE ${W}/people/m`)).toBeDefined();

    TestBed.resetTestingModule();
    const mine = weddingApi()
      .reply(`GET ${W}`, { ...wedding, my_role: 'contributor' })
      .reply(`GET ${W}/members`, [{ ...people[1] }, { ...people[2], user_id: 'asha' }]);
    const chen = await Screen.open(`${W}/people`, mine);
    expect(() => chen.button('Invite relatives')).toThrow();
    await chen.click('Leave');
    await agree(chen);
    expect(mine.sent(`POST ${W}/leave`)).toBeDefined();
  });
});

describe('preparations', () => {
  const needs = {
    people: [{ id: 'm', name: 'Meera', relationship: '', notes: '' }],
    roles: [{ id: 'r', ceremony_id: 'a', role: 'Opens the door', person_id: 'm', status: 'possible' }],
    items: [{ id: 'i', ceremony_id: 'a', title: 'A lamp', done: false }],
  };
  const page = () =>
    weddingApi()
      .reply(`GET ${W}/preparations`, needs)
      .reply(`GET ${W}/ceremonies`, [
        ceremony('a', { details: [detail('m', { kind: 'materials', items: ['A lamp', 'Flowers'] })] }),
      ]);

  it('offers only what is missing, and confirms a role when told to', async () => {
    const api = page()
      .reply(`PUT ${W}/roles/r`, needs)
      .reply(`POST ${W}/roles`, needs)
      .reply(`POST ${W}/items`, needs)
      .reply(`PUT ${W}/items/i`, needs)
      .reply(`DELETE ${W}/items/i`, needs);
    const screen = await Screen.open(`${W}/preparations`, api);
    expect(screen.text).toContain('Perhaps Meera');
    expect(() => screen.button('A lamp')).toThrow();
    await screen.click('Flowers');
    expect(api.sent(`POST ${W}/items`)?.body).toEqual({ ceremony_id: 'a', title: 'Flowers' });
    await screen.click('Confirm Opens the door');
    expect(api.sent(`PUT ${W}/roles/r`)?.body).toEqual({
      role: 'Opens the door',
      person_id: 'm',
      status: 'confirmed',
    });
    await screen.fill('Who takes the role Opens the door', 'Choose…');
    expect(api.sent(`PUT ${W}/roles/r`)?.body).toMatchObject({ person_id: null, status: 'possible' });
    await screen.fill('New role for Ceremony a', 'Sings');
    await screen.submit();
    expect(api.sent(`POST ${W}/roles`)?.body).toEqual({ ceremony_id: 'a', role: 'Sings' });
    await screen.tick('A lamp');
    expect(api.sent(`PUT ${W}/items/i`)?.body).toEqual({ title: 'A lamp', done: true });
    await screen.click('Remove A lamp');
    expect(api.sent(`DELETE ${W}/items/i`)).toBeDefined();
  });

  it('turns a suggestion into a task, with a due date from the wedding day', async () => {
    const idea = {
      title: 'Book the hall',
      details: 'Ask about parking',
      ceremony: 'ceremony A',
      weeks_before: 2,
      why: 'Halls fill up.',
    };
    const api = page().reply(`GET ${W}/ai/drafts`, [draft('tasks', { tasks: { tasks: [idea] } })]);
    const screen = await Screen.open(`${W}/preparations`, api);
    await screen.click('Add Book the hall');
    expect(api.sent(`POST ${W}/tasks`)?.body).toEqual({
      title: 'Book the hall',
      details: 'Ask about parking',
      ceremony_id: 'a',
      due_date: '2027-11-05',
    });
    await screen.click('Clear');
    expect(api.sent(`DELETE ${W}/ai/drafts/d-tasks`)).toBeDefined();
  });

  it('adds, ticks and changes tasks, and warns when someone saved first', async () => {
    const api = page().reply(`GET ${W}/tasks`, [
      task('Hall', { owners: ['ben'], due_date: '2020-01-01' }),
      task('Food', { status: 'done' }),
    ]);
    const screen = await Screen.open(`${W}/preparations`, api);
    expect(screen.text).toContain('Ben · by Wed 1 Jan');
    await screen.tick('Done: Hall');
    expect(api.sent(`PUT ${W}/tasks/Hall`)?.body).toMatchObject({
      status: 'done',
      version: 1,
      owners: ['ben'],
    });
    await screen.click('Add task');
    await screen.fill('What needs doing?', 'Buy flowers');
    await screen.tick('Chen');
    await screen.submit();
    expect(api.sent(`POST ${W}/tasks`)?.body).toMatchObject({ title: 'Buy flowers', owners: ['chen'] });
    api.reply(
      `PUT ${W}/tasks/Hall`,
      new ApiError('Changed.', 409, task('Hall', { version: 5, title: 'Bigger hall' })),
    );
    await screen.click('Hall');
    await screen.fill('Details', 'Near the station');
    await screen.submit();
    expect(screen.text).toContain('Bigger hall');
    await screen.click('Use the newer version');
    expect(screen.field('What needs doing?').value).toBe('Bigger hall');
    await screen.click('Delete', screen.root.querySelector('dialog') ?? undefined);
    expect(api.sent(`DELETE ${W}/tasks/Hall`)).toBeDefined();
  });

  it('prints a sheet with what is still open', async () => {
    const api = page().reply(`GET ${W}/tasks`, [task('Hall')]);
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const screen = await Screen.open(`${W}/print`, api);
    expect(screen.text).toContain('Opens the door: Meera (not confirmed)');
    expect(screen.text).toContain('☐ Hall');
    await screen.click('Print');
    expect(print).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
