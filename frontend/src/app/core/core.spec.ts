import { guestPage } from '../testing';
import { languagesOf, moment } from '../features/invitations/invitation-card';
import { publicError } from '../features/public/public-errors';
import { ApiError } from './api';
import { copyText, whatsappLink } from './copy';
import { ago, fullDate, showDate, showTime, timeHere, weddingDates } from './dates';
import { Sender, newerVersion } from './form';
import { Loaded } from './loaded';
import { Notices } from './notices';

describe('dates and times', () => {
  it('reads naturally, in English and Hindi', () => {
    expect(showDate('2027-11-19')).toBe('Fri 19 Nov 2027');
    expect(fullDate('2027-11-19')).toContain('19 November 2027');
    expect(fullDate('2027-11-19', 'hi-IN')).toContain('नवंबर');
    expect(showTime('18:30:00')).toBe('6:30 pm');
  });

  it('is only as exact as the family has been', () => {
    const none = { month: null, start_date: null, end_date: null };
    expect(weddingDates({ ...none, date_kind: 'undecided' })).toBe('Date to be decided');
    expect(weddingDates({ ...none, date_kind: 'month', month: '2027-11' })).toBe('November 2027');
    expect(weddingDates({ ...none, date_kind: 'exact', start_date: '2027-11-19' })).toBe('Fri 19 Nov 2027');
    expect(
      weddingDates({ ...none, date_kind: 'range', start_date: '2027-11-19', end_date: '2027-11-21' }),
    ).toBe('Fri 19 Nov to Sun 21 Nov 2027');
  });

  it('says what time an event is for a relative abroad', () => {
    const event = { starts_at: '2027-11-19T13:00:00Z', start_time: '18:30', time_zone: 'Asia/Kolkata' };
    expect(timeHere(event, 'Europe/London')).toContain('1:00 pm');
    expect(timeHere(event, 'Asia/Kolkata')).toBe('');
    expect(timeHere({ ...event, starts_at: null })).toBe('');
  });

  it('finds the moment of a clock time, also around a change of clocks', () => {
    expect(moment('2027-11-19', '18:30:00', 'Asia/Kolkata')).toBe('2027-11-19T13:00:00.000Z');
    expect(moment('2027-03-28', '12:00', 'Europe/London')).toBe('2027-03-28T11:00:00.000Z');
    expect(moment('2027-03-27', '12:00', 'Europe/London')).toBe('2027-03-27T12:00:00.000Z');
  });

  it('says how long ago something happened', () => {
    const now = Date.parse('2027-01-02T12:00:00Z');
    expect(ago('2027-01-02T11:59:50Z', now)).toBe('just now');
    expect(ago('2027-01-02T11:30:00Z', now)).toBe('30 min ago');
    expect(ago('2027-01-02T09:00:00Z', now)).toBe('3 h ago');
    expect(ago('2026-12-25T09:00:00Z', now)).toBe('Fri 25 Dec');
  });
});

describe('sending', () => {
  it('sends once at a time, and keeps the error to show', async () => {
    const sender = new Sender();
    const first = sender.run(() => Promise.reject(new Error('No.')));
    expect(await sender.run(() => Promise.resolve())).toBe(false);
    expect(await first).toBe(false);
    expect(sender.error()).toBe('No.');
    expect(await sender.run(() => Promise.resolve())).toBe(true);
    expect(sender.error()).toBe('');
  });

  it('recognises a newer version, and passes on any other error', () => {
    expect(newerVersion(new ApiError('', 409, { version: 4 }))).toEqual({ version: 4 });
    expect(() => newerVersion(new ApiError('Taken.', 409))).toThrow('Taken.');
    expect(() => newerVersion(new Error('Lost.'))).toThrow('Lost.');
  });

  it('keeps what was there when a refresh fails', async () => {
    const fetch = vi.fn().mockResolvedValueOnce('old').mockRejectedValueOnce(new Error('Lost.'));
    const loaded = new Loaded<string>(fetch);
    await loaded.reload();
    await loaded.reload();
    expect(loaded.value()).toBe('old');
    expect(loaded.error()).toBe('Lost.');
  });

  it('copies words, or says that it could not', async () => {
    const notices = new Notices();
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await copyText('hello', notices);
    expect(notices.message()).toBe('Link copied.');
    await copyText('hello', notices);
    expect(notices.message()).toContain('copy it yourself');
    vi.unstubAllGlobals();
    expect(whatsappLink('a & b\nc')).toBe('https://wa.me/?text=a%20%26%20b%0Ac');
  });
});

describe('languages', () => {
  it('starts with the household’s own, if the invitation has it', () => {
    const page = guestPage({ language: 'hi' });
    expect(languagesOf(page)).toEqual(['hi', 'en']);
    expect(languagesOf(guestPage())).toEqual(['en', 'hi']);
    expect(languagesOf({ ...page, words: { ...page.words, language: 'en' } })).toEqual(['en']);
  });

  it('explains problems in the language being read', () => {
    const closed = new ApiError('Replies have closed.', 409, null, 'replies_closed');
    expect(publicError(closed, 'en')).toBe('Replies have closed.');
    expect(publicError(closed, 'hi')).toContain('समाप्त');
    expect(publicError(new Error('Odd.'), 'hi')).toContain('दोबारा');
  });
});
