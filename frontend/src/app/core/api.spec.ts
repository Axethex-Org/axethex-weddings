import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { FakeSession } from '../testing';
import { Api, ApiError } from './api';
import { Session } from './session';

describe('Api', () => {
  const session = Object.assign(new FakeSession(), { token: () => Promise.resolve('token') });
  const fetcher = vi.fn<typeof fetch>();
  let api: Api;

  beforeEach(() => {
    vi.stubGlobal('fetch', fetcher);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Session, useValue: session }],
    });
    api = TestBed.inject(Api);
  });

  afterEach(() => vi.unstubAllGlobals());

  const failure = (promise: Promise<unknown>) =>
    promise.then(
      () => expect.fail('This should have been refused.'),
      (error: unknown) => error as ApiError,
    );

  it('sends who you are', async () => {
    fetcher.mockResolvedValue(Response.json({ id: 'e1' }));
    expect(await api.post('/weddings/w1/tasks', { title: 'Hall' })).toEqual({ id: 'e1' });
    const [url, options] = fetcher.mock.lastCall ?? [];
    expect(url).toBe('/api/v1/weddings/w1/tasks');
    expect(options?.headers).toEqual({
      Authorization: 'Bearer token',
      'Content-Type': 'application/json',
    });
    expect(options?.body).toBe('{"title":"Hall"}');
  });

  it('handles replies without content', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await api.delete('/me')).toBeUndefined();
    fetcher.mockResolvedValueOnce(Response.json({ id: 1 }));
    expect(await api.put('/me', {})).toEqual({ id: 1 });
  });

  it("passes on the backend's words", async () => {
    const error = { code: 'conflict', message: 'Someone changed this.', details: { version: 2 } };
    fetcher.mockResolvedValue(Response.json({ error }, { status: 409 }));
    const caught = await failure(api.get('/weddings'));
    expect(caught).toMatchObject({ message: 'Someone changed this.', status: 409, details: { version: 2 } });
  });

  it('explains a lost connection and a broken server', async () => {
    fetcher.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await failure(api.get('/weddings'))).toMatchObject({ status: 0 });
    fetcher.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
    expect((await failure(api.get('/weddings'))).message).toContain('having trouble');
  });

  it('signs out when the session has ended', async () => {
    const go = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const error = { code: 'signed_out', message: 'Sign in again.', details: null };
    fetcher.mockResolvedValue(Response.json({ error }, { status: 401 }));
    expect((await failure(api.get('/me'))).message).toBe('Sign in again.');
    expect(session.signOut).toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith(['/sign-in']);
  });
});
