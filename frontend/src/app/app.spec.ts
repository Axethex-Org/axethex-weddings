import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { App } from './app';
import { Api } from './core/api';
import { forgetInvitation, keptInvitation } from './core/invitation';
import { Notices } from './core/notices';
import { Session } from './core/session';
import { FakeSession, Screen, openDialogs, wedding, weddingApi } from './testing';

const url = () => TestBed.inject(Router).url;

function signedOut(): FakeSession {
  const session = new FakeSession();
  session.userId.set(null);
  return session;
}

describe('the frame', () => {
  it('counts what is new, asks questions, sends feedback, and leaves guests alone', async () => {
    const api = weddingApi().reply('GET /notifications', { unread: 3, notifications: [] });
    openDialogs();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'weddings', children: [] },
          { path: 'i', children: [] },
        ]),
        { provide: Api, useValue: api },
        { provide: Session, useValue: new FakeSession() },
      ],
    });
    const fixture = TestBed.createComponent(App);
    const root = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const button = (words: string) =>
      [...root.querySelectorAll('button')].filter((each) => each.textContent.includes(words)).at(-1);
    await TestBed.inject(Router).navigateByUrl('/weddings');
    await settle();
    expect(root.querySelector('[aria-label="Notifications, 3 new"]')).toBeTruthy();

    const answer = TestBed.inject(Notices).ask({
      title: 'Sure?',
      text: 'Think.',
      action: 'Go',
      danger: true,
    });
    await settle();
    button('Go')?.click();
    expect(await answer).toBe(true);
    await settle();

    button('Send feedback')?.click();
    await settle();
    const box = root.querySelector('textarea') as HTMLTextAreaElement;
    box.value = 'Lovely';
    box.dispatchEvent(new Event('input'));
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(api.sent('POST /feedback')?.body).toEqual({ page: 'weddings', text: 'Lovely' });
    expect(root.textContent).toContain('Thank you.');

    await TestBed.inject(Router).navigateByUrl('/i');
    await settle();
    expect(root.querySelector('header')).toBeNull();
    expect(root.querySelector('footer')).toBeNull();
  });
});

describe('getting in', () => {
  const preview = { wedding_name: 'Asha & Dev', organiser_name: 'Asha', role: 'coordinator' };

  afterEach(forgetInvitation);

  it('sends visitors to sign in, then to their weddings', async () => {
    const session = signedOut();
    const screen = await Screen.open('/weddings', weddingApi(), session);
    expect(url()).toBe('/sign-in');
    await screen.submit();
    expect(screen.text).toContain('Check your email address.');
    await screen.fill('Email', 'asha@example.com');
    await screen.fill('Password', 'secret password');
    session.userId.set('asha');
    await screen.submit();
    expect(session.signIn).toHaveBeenCalledWith('asha@example.com', 'secret password');
    expect(url()).toBe('/weddings');
    expect(screen.text).toContain('Asha & Dev');
  });

  it('creates an account and says to check the email', async () => {
    const session = signedOut();
    const screen = await Screen.open('/sign-up', weddingApi(), session);
    await screen.submit();
    expect(screen.text).toContain('Add your name');
    await screen.fill('Your name', 'Asha');
    await screen.fill('Email', 'asha@example.com');
    await screen.fill('New password', 'long enough');
    await screen.submit();
    expect(session.signUp).toHaveBeenCalledWith('Asha', 'asha@example.com', 'long enough');
    await screen.click('Send it again');
    expect(session.resend).toHaveBeenCalledWith('asha@example.com');
  });

  it('uses the secret in an email only when someone presses the button', async () => {
    const session = signedOut();
    const screen = await Screen.open('/confirm#token_hash=abc&type=email', weddingApi(), session);
    expect(session.confirm).not.toHaveBeenCalled();
    session.confirm.mockImplementationOnce(() => {
      session.userId.set('asha');
      return Promise.resolve();
    });
    await screen.click('Confirm my email');
    expect(url()).toBe('/weddings');
    TestBed.resetTestingModule();
    expect((await Screen.open('/confirm', weddingApi(), session)).text).toContain('This link is incomplete');
  });

  it('sends a password link, and turns emails off without signing in', async () => {
    const session = new FakeSession();
    const screen = await Screen.open('/forgot-password', weddingApi(), session);
    await screen.fill('Email', 'asha@example.com');
    await screen.submit();
    expect(session.sendPasswordLink).toHaveBeenCalledWith('asha@example.com');
    TestBed.resetTestingModule();
    const off = await Screen.open('/unsubscribe#secret', weddingApi(), signedOut());
    await off.click('Turn emails off');
    expect(off.text).toContain('Emails are off');
  });

  it('shows an invitation to help, keeps it for later and joins', async () => {
    const api = weddingApi()
      .reply('POST /member-invitations/preview', preview)
      .reply('POST /member-invitations/accept', { wedding_id: 'w1' });
    const visitor = await Screen.open('/join#secret', api, signedOut());
    expect(visitor.text).toContain('Asha has invited you');
    expect(keptInvitation()).toBe('secret');
    TestBed.resetTestingModule();
    const screen = await Screen.open('/weddings', api);
    expect(url()).toBe('/join');
    await screen.click('Join this wedding');
    expect(api.sent('POST /member-invitations/accept')?.body).toEqual({ token: 'secret' });
    expect(url()).toBe('/weddings/w1');
    expect(keptInvitation()).toBeNull();
  });

  it('explains a link that is wrong', async () => {
    const api = weddingApi().reply(
      'POST /member-invitations/preview',
      new Error('This link was turned off.'),
    );
    const screen = await Screen.open('/join#secret', api);
    expect(screen.text).toContain('This link was turned off.');
    await screen.click('Go to your weddings');
    expect(url()).toBe('/weddings');
  });
});

describe('your own pages', () => {
  it('starts a wedding only once both partners have agreed', async () => {
    const api = weddingApi()
      .reply('GET /me', { can_start_weddings: true })
      .reply('GET /weddings', [{ ...wedding, status: 'archived' }])
      .reply('POST /weddings', wedding);
    const list = await Screen.open('/weddings', api);
    expect(list.text).toContain('Whose wedding is it?');
    await list.click('Show archived weddings (1)');
    expect(list.text).toContain('Asha & Dev');
    await list.click('New wedding');
    await list.fill("One partner's name", 'Asha');
    await list.fill("The other partner's name", 'Dev');
    await list.submit();
    expect(api.sent('POST /weddings')).toBeUndefined();
    await list.tick('Both partners are adults');
    await list.submit();
    expect(api.sent('POST /weddings')?.body).toMatchObject({
      partner_one: 'Asha',
      date_kind: 'undecided',
      start_date: null,
      adults_agree: true,
    });
    expect(url()).toBe('/weddings/w1');
  });

  it('saves a profile, ends sessions and deletes the account', async () => {
    const place = {
      id: 's1',
      device: 'Safari',
      current: false,
      created_at: '',
      last_seen_at: '2026-12-01T00:00:00Z',
    };
    const api = weddingApi()
      .reply('GET /me', { display_name: 'Asha', colour: 'mint', language: 'en', time_zone: '' })
      .reply('GET /me/sessions', [place]);
    const screen = await Screen.open('/profile', api);
    await screen.fill('Your name', ' ');
    await screen.submit();
    expect(screen.text).toContain('Add your name');
    await screen.fill('Your name', 'Asha R');
    await screen.submit();
    expect(api.sent('PUT /me')?.body).toMatchObject({ display_name: 'Asha R' });
    await screen.click('Sign out there');
    expect(api.sent('DELETE /me/sessions/s1')).toBeDefined();
    await screen.click('Delete account');
    TestBed.inject(Notices).reply(true);
    await screen.settle();
    expect(api.sent('DELETE /me')).toBeDefined();
    expect(screen.session.signOut).toHaveBeenCalled();
  });

  it('lists notifications, marks them read and turns kinds off', async () => {
    const news = {
      id: 1,
      wedding_id: 'w1',
      wedding_name: 'Asha & Dev',
      actor_name: 'Ben',
      kind: 'tasks',
      text: 'gave you “Hall”',
      page: 'preparations',
      created_at: '2026-12-01T00:00:00Z',
      read_at: null,
    };
    const api = weddingApi()
      .reply('GET /notifications', { unread: 1, notifications: [news] })
      .reply('GET /notifications/preferences', { muted: [], email: true })
      .reply('PUT /notifications/preferences', { muted: ['tasks'], email: true });
    const screen = await Screen.open('/notifications', api);
    expect(screen.text).toMatch(/New ?Ben gave you “Hall”/);
    expect(api.sent('POST /notifications/read')).toBeDefined();
    await screen.tick('Tasks given to you');
    expect(api.sent('PUT /notifications/preferences')?.body).toEqual({ muted: ['tasks'], email: true });
    await screen.tick("Email me what I've missed");
    expect(api.sent('PUT /notifications/preferences')?.body).toEqual({ muted: ['tasks'], email: false });
  });

  it('has pages for privacy and for wrong addresses', async () => {
    expect((await Screen.open('/about', weddingApi())).text).toContain('AI, which can be wrong');
    TestBed.resetTestingModule();
    expect((await Screen.open('/nowhere', weddingApi())).root.querySelector('h1')).toBeTruthy();
    TestBed.resetTestingModule();
    expect((await Screen.open('/', weddingApi(), signedOut())).text).toContain('Traditions remembered.');
  });
});
