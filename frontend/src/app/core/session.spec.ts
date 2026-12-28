import { TestBed } from '@angular/core/testing';

import { Session } from './session';

/** A token the client can read. Nothing here checks its signature. */
function token(): string {
  const part = (value: object) => btoa(JSON.stringify(value)).replaceAll('=', '');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${part({ alg: 'ES256', typ: 'JWT' })}.${part({ sub: 'asha', exp })}.c2ln`;
}

describe('Session', () => {
  const replies = new Map<string, () => Response>();
  const asked: string[] = [];

  beforeEach(() => {
    localStorage.clear();
    asked.length = 0;
    replies.set('/api/v1/config', () =>
      Response.json({
        environment: 'test',
        supabase_url: 'http://auth.test',
        supabase_publishable_key: 'public',
      }),
    );
    vi.stubGlobal('fetch', (input: string) => {
      const path = new URL(input, location.origin).pathname;
      asked.push(path);
      return Promise.resolve(replies.get(path)?.() ?? new Response('{}', { status: 200 }));
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('signs in, gives a token and signs out', async () => {
    const user = { id: 'asha', email: 'asha@example.com' };
    replies.set('/auth/v1/token', () =>
      Response.json({
        access_token: token(),
        refresh_token: 'r',
        expires_in: 3600,
        token_type: 'bearer',
        user,
      }),
    );
    const session = TestBed.inject(Session);
    expect(await session.restore()).toBe(false);
    expect(await session.token()).toBeNull();
    await session.signIn('asha@example.com', 'password');
    expect(session.userId()).toBe('asha');
    expect(await session.token()).toBeTruthy();
    await session.signOut();
    expect(session.userId()).toBeNull();
    expect(asked.filter((path) => path === '/api/v1/config')).toHaveLength(1);
  });

  it('explains a refused password in plain words', async () => {
    const error = { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' };
    replies.set('/auth/v1/token', () => Response.json(error, { status: 400 }));
    await expect(TestBed.inject(Session).signIn('a@example.com', 'x')).rejects.toThrow("don't match");
  });

  it('sends the emails for a new account and a forgotten password', async () => {
    const session = TestBed.inject(Session);
    await session.signUp('Asha', 'asha@example.com', 'long password');
    await session.sendPasswordLink('asha@example.com');
    expect(asked).toEqual(expect.arrayContaining(['/auth/v1/signup', '/auth/v1/recover']));
    await expect(session.changePassword('another password')).rejects.toThrow('Try again');
  });

  it('uses the secret from an email, and explains one that has expired', async () => {
    const user = { id: 'asha', email: 'asha@example.com' };
    const session = TestBed.inject(Session);
    await session.resend('asha@example.com');
    expect(asked).toContain('/auth/v1/resend');
    const error = { code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' };
    replies.set('/auth/v1/verify', () => Response.json(error, { status: 403 }));
    await expect(session.confirm('old', 'email')).rejects.toThrow('already used');
    replies.set('/auth/v1/verify', () =>
      Response.json({
        access_token: token(),
        refresh_token: 'r',
        expires_in: 3600,
        token_type: 'bearer',
        user,
      }),
    );
    await session.confirm('new', 'email');
    expect(session.userId()).toBe('asha');
  });

  it('tries again after the site was unreachable', async () => {
    replies.set('/api/v1/config', () => new Response('', { status: 503 }));
    const session = TestBed.inject(Session);
    await expect(session.restore()).rejects.toThrow('having trouble');
    replies.set('/api/v1/config', () =>
      Response.json({ environment: 'test', supabase_url: 'http://auth.test' }),
    );
    expect(await session.restore()).toBe(false);
  });
});
