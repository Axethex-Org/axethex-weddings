import type { WeddingDetails } from './models';

function utc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** Return a date such as "Fri 5 Mar 2027". */
export function showDate(date: string, year = true, locale = 'en-GB'): string {
  return utc(date)
    .toLocaleDateString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(year ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    })
    .replaceAll(',', '');
}

/** Return a date in full, such as "Friday 5 March 2027", for an invitation. */
export function fullDate(date: string, locale = 'en-GB'): string {
  return utc(date).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Return a clock time such as "6:30 pm". */
export function showTime(time: string, locale = 'en-GB'): string {
  return new Date(`2000-01-01T${time.slice(0, 5)}:00Z`).toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
}

/** Return today's date where the reader is. */
export function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

type Dates = Pick<WeddingDetails, 'date_kind' | 'month' | 'start_date' | 'end_date'>;

/** Return when a wedding is, only as exactly as the family has decided. */
export function weddingDates(wedding: Dates): string {
  if (wedding.date_kind === 'month' && wedding.month) {
    return utc(`${wedding.month}-01`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  if (!wedding.start_date) return 'Date to be decided';
  if (!wedding.end_date) return showDate(wedding.start_date);
  return `${showDate(wedding.start_date, false)} to ${showDate(wedding.end_date)}`;
}

type Moment = { starts_at: string | null; start_time?: string | null; time_zone: string };

/** Return an event's time where the reader is, or nothing if it's the same as there. */
export function timeHere(event: Moment, zone?: string, locale = 'en-GB'): string {
  if (!event.starts_at || !event.start_time) return '';
  const at = new Date(event.starts_at);
  const show = (timeZone?: string) =>
    at.toLocaleString(locale, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      ...(timeZone ? { timeZone } : {}),
    });
  const here = show(zone);
  return here === show(event.time_zone) ? '' : here;
}

/** Return how long ago something happened. */
export function ago(moment: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(moment).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return showDate(moment.slice(0, 10), false);
}

/** Return a moment's date. */
export function dayOf(moment: string): string {
  return showDate(moment.slice(0, 10), false);
}
