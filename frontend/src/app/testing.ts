import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';
import { Api, ApiError } from './core/api';
import type {
  Calendar,
  Ceremony,
  Detail,
  Draft,
  GuestList,
  GuestPage,
  Household,
  Invitation,
  Person,
  Preparations,
  Task,
  Totals,
  Wedding,
  WeddingEvent,
} from './core/models';
import { Session } from './core/session';

interface Call {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
}

/** Answers from a list instead of a server, and remembers what was asked. */
export class FakeApi implements Pick<Api, 'get' | 'post' | 'put' | 'delete'> {
  readonly calls: Call[] = [];
  readonly replies = new Map<string, unknown>();

  /** Set the answer to a request. An error is thrown instead of returned. */
  reply(request: string, answer: unknown): this {
    this.replies.set(request, answer);
    return this;
  }

  /** Return what was sent with the last request of a kind. */
  sent(request: string): Call | undefined {
    return this.calls.findLast((call) => `${call.method} ${call.path}` === request);
  }

  get<T>(path: string): Promise<T> {
    return this.answer<T>({ method: 'GET', path });
  }

  post<T = void>(path: string, body?: unknown): Promise<T> {
    return this.answer<T>({ method: 'POST', path, body });
  }

  put<T = void>(path: string, body: unknown): Promise<T> {
    return this.answer<T>({ method: 'PUT', path, body });
  }

  delete<T = void>(path: string): Promise<T> {
    return this.answer<T>({ method: 'DELETE', path });
  }

  private answer<T>(call: Call): Promise<T> {
    this.calls.push(call);
    const request = `${call.method} ${call.path}`;
    const answer = this.replies.get(request) ?? this.replies.get(request.split('?')[0] ?? '');
    if (answer instanceof Error) return Promise.reject(answer);
    if (answer === undefined && call.method === 'GET') {
      return Promise.reject(new ApiError(`No answer for ${request}`, 500));
    }
    return Promise.resolve(structuredClone(answer) as T);
  }
}

export const wedding: Wedding = {
  id: 'w1',
  partner_one: 'Asha',
  partner_two: 'Dev',
  date_kind: 'range',
  month: null,
  start_date: '2027-11-19',
  end_date: '2027-11-21',
  locations: ['Example Town'],
  languages: [],
  time_zone: 'Asia/Kolkata',
  expected_guests: null,
  status: 'planning',
  version: 3,
  created_at: '2026-12-01T00:00:00Z',
  my_role: 'organiser',
  guests_erased_at: null,
};

function person(user_id: string, display_name: string, role: Person['role']): Person {
  return { user_id, display_name, role, colour: 'mint', status: 'active', joined_at: '2026-12-01T00:00:00Z' };
}

export const people = [
  person('asha', 'Asha', 'organiser'),
  person('ben', 'Ben', 'coordinator'),
  person('chen', 'Chen', 'contributor'),
];

export function detail(id: string, changes: Partial<Detail> = {}): Detail {
  return {
    id,
    kind: 'meaning',
    state: 'suggestion',
    text: 'An invented story.',
    question: '',
    options: [],
    items: [],
    links: [],
    told_by: '',
    confirmed_by: null,
    confirmed_at: null,
    version: 1,
    ...changes,
  };
}

/** Every ceremony in the tests is invented. */
export function ceremony(id: string, changes: Partial<Ceremony> = {}): Ceremony {
  return {
    id,
    name: `Ceremony ${id}`,
    other_names: [],
    side: 'both',
    status: 'included',
    origin: 'ai',
    why: '',
    position: 1,
    version: 1,
    after: [],
    details: [detail(`${id}-meaning`)],
    ...changes,
  };
}

export function event(id: string, changes: Partial<WeddingEvent> = {}): WeddingEvent {
  return {
    id,
    title: `Event ${id}`,
    ceremony_id: null,
    date: '2027-11-19',
    start_time: '18:30:00',
    end_time: null,
    place: 'Example Hall',
    address: '',
    notes: '',
    time_zone: 'Asia/Kolkata',
    status: 'confirmed',
    version: 1,
    starts_at: '2027-11-19T13:00:00Z',
    ends_at: null,
    out_of_date: 0,
    ...changes,
  };
}

export function task(id: string, changes: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    details: '',
    ceremony_id: null,
    due_date: null,
    status: 'to_do',
    owners: [],
    created_by: 'asha',
    version: 1,
    ...changes,
  };
}

export function household(id: string, changes: Partial<Household> = {}): Household {
  return {
    id,
    name: `The ${id} family`,
    adults: 2,
    children: 1,
    group_id: 'g1',
    language: 'en',
    phone: '',
    no_more_messages: false,
    own_events: false,
    event_ids: ['e1'],
    status: 'not_shared',
    shared_at: null,
    out_of_date: false,
    link_on: true,
    reply: null,
    ...changes,
  };
}

export function guests(...households: Household[]): GuestList {
  return { groups: [{ id: 'g1', name: 'Friends', event_ids: ['e1'] }], households };
}

export const invitation: Invitation = {
  design: 'garland',
  colour: 'rose',
  language: 'both',
  heading_en: 'Join us',
  message_en: 'We would love to see you.',
  heading_hi: 'आइए',
  message_hi: 'आप सादर आमंत्रित हैं।',
  hosts: 'Both families',
  reply_by: '2027-10-31',
  unchecked_en: false,
  unchecked_hi: false,
  version: 2,
  status: 'draft',
  approved_by: null,
  approved_at: null,
  to_do: [],
  fingerprint: 'f1',
};

export function guestPage(changes: Partial<GuestPage> = {}): GuestPage {
  const { design, colour, language, heading_en, message_en, heading_hi, message_hi, hosts, reply_by } =
    invitation;
  return {
    partner_one: 'Asha',
    partner_two: 'Dev',
    household_name: 'The Rao family',
    household_size: 3,
    language: 'en',
    words: { design, colour, language, heading_en, message_en, heading_hi, message_hi, hosts, reply_by },
    events: [
      {
        id: 'e1',
        title: 'Event e1',
        date: '2027-11-19',
        start_time: '18:30:00',
        end_time: '21:00:00',
        place: 'Example Hall',
        address: '1 Example Road',
        time_zone: 'Asia/Kolkata',
      },
    ],
    can_reply: true,
    reply: null,
    ...changes,
  };
}

export function draft(kind: Draft['kind'], changes: Partial<Draft> = {}): Draft {
  return {
    id: `d-${kind}`,
    kind,
    ceremony_id: null,
    language: 'en',
    status: 'ready',
    error: '',
    created_at: '2026-12-01T00:00:00Z',
    decided: [],
    pages: [],
    explore: null,
    ceremony: null,
    tasks: null,
    wording: null,
    translate: null,
    ...changes,
  } as Draft;
}

export const calendar: Calendar = { events: [event('e1')], advised: [], clashes: [], not_placed: [] };
export const preparations: Preparations = { people: [], roles: [], items: [] };
export const totals: Totals = {
  events: [
    {
      event_id: 'e1',
      title: 'Event e1',
      date: '2027-11-19',
      invited: 1,
      yes: 0,
      no: 0,
      maybe: 0,
      waiting: 1,
      attending: 0,
    },
  ],
  households: 1,
  replied: 0,
  with_dietary: 0,
  with_access_needs: 0,
};
const nothing = {
  country: '',
  state: '',
  district: '',
  town: '',
  tradition: '',
  languages: '',
  known_ceremonies: [],
  customs: '',
};

/** Return answers for a wedding with little in it. Asha is signed in. */
export function weddingApi(): FakeApi {
  const api = new FakeApi();
  const answers: Record<string, unknown> = {
    '': wedding,
    '/members': people,
    '/revision': { revision: 1 },
    '/activity': { events: [], next_before: null },
    '/traditions': { one: nothing, two: nothing },
    '/ceremonies': [ceremony('a'), ceremony('b')],
    '/reviews': [],
    '/review-requests': [],
    '/member-invitations': [],
    '/calendar': calendar,
    '/preparations': preparations,
    '/tasks': [],
    '/guests': guests(household('Rao')),
    '/guests/count': { households: 1, adults: 2, children: 1 },
    '/replies/totals': totals,
    '/invitation': invitation,
    '/invitation/preview': guestPage(),
    '/ai/drafts': [],
    '/overview': {
      wedding,
      days_to_go: 300,
      first_day: '2027-11-19',
      next_step: { text: 'Add your guests.', page: 'guests' },
      next_events: [],
      needs_you: [],
      progress: { ceremonies: 2, questions: 0, tasks: 0, tasks_done: 0, households: 1, replies: 0 },
      new_here: false,
    },
  };
  for (const [path, answer] of Object.entries(answers)) api.reply(`GET /weddings/w1${path}`, answer);
  return api
    .reply('GET /me/ai-allowance', { limit: 25, used: 5 })
    .reply('GET /weddings', [wedding])
    .reply('GET /notifications', { unread: 0, notifications: [] });
}

/** Stands in for Supabase Auth. */
export class FakeSession {
  readonly userId = signal<string | null>('asha');
  readonly restore = vi.fn(() => Promise.resolve(this.userId() !== null));
  readonly signIn = vi.fn(() => Promise.resolve());
  readonly signUp = vi.fn(() => Promise.resolve());
  readonly resend = vi.fn(() => Promise.resolve());
  readonly confirm = vi.fn(() => Promise.resolve());
  readonly sendPasswordLink = vi.fn(() => Promise.resolve());
  readonly changePassword = vi.fn(() => Promise.resolve());
  readonly signOut = vi.fn(() => {
    this.userId.set(null);
    return Promise.resolve();
  });
}

/** The test browser has no dialogs, so open them plainly. */
export function openDialogs(): void {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
}

/** A page of the real app, on a stand-in API, with ways to use it as a person would. */
export class Screen {
  private filled?: HTMLInputElement;

  private constructor(
    private readonly harness: RouterTestingHarness,
    readonly api: FakeApi,
    readonly session: FakeSession,
  ) {}

  static async open(url: string, api: FakeApi, session = new FakeSession()): Promise<Screen> {
    openDialogs();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          routes,
          withComponentInputBinding(),
          withRouterConfig({ paramsInheritanceStrategy: 'always' }),
        ),
        { provide: Api, useValue: api },
        { provide: Session, useValue: session },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    const screen = new Screen(harness, api, session);
    await screen.settle();
    return screen;
  }

  /** Wait for requests to finish and the page to catch up. */
  async settle(): Promise<void> {
    for (let turn = 0; turn < 3; turn++) {
      await new Promise((resolve) => setTimeout(resolve));
      await this.harness.fixture.whenStable();
    }
  }

  get root(): HTMLElement {
    return this.harness.fixture.nativeElement as HTMLElement;
  }

  get text(): string {
    return this.root.textContent.replaceAll(/\s+/g, ' ');
  }

  /** Find a button or link by its label or words. */
  button(name: string, scope: Element = this.root): HTMLElement {
    const all = [...scope.querySelectorAll<HTMLElement>('button, a')];
    const words = (each: HTMLElement) =>
      (each.getAttribute('aria-label') ?? each.textContent).replaceAll(/\s+/g, ' ').trim();
    const found =
      all.find((each) => words(each) === name) ?? all.find((each) => words(each).startsWith(name));
    if (!found) throw new Error(`No button "${name}" among: ${all.map(words).join(' | ')}`);
    return found;
  }

  async click(name: string, scope?: Element): Promise<void> {
    this.button(name, scope).click();
    await this.settle();
  }

  /** Find a field by its label. */
  field(name: string): HTMLInputElement {
    const labels = [...this.root.querySelectorAll('label')];
    const label = labels.findLast((each) => each.textContent.trim().startsWith(name));
    const found =
      label?.querySelector('input, select, textarea') ?? this.root.querySelector(`[aria-label="${name}"]`);
    if (!found) throw new Error(`No field "${name}"`);
    return found as HTMLInputElement;
  }

  async fill(name: string, value: string): Promise<void> {
    const field = this.field(name);
    this.filled = field;
    const options = field instanceof HTMLSelectElement ? [...field.options] : [];
    const option = options.findIndex((each) => each.textContent.trim() === value);
    if (field instanceof HTMLSelectElement) field.selectedIndex = option;
    else field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await this.settle();
  }

  async tick(name: string): Promise<void> {
    this.field(name).click();
    await this.settle();
  }

  /** Send the form that was filled in last, or the one on top. */
  async submit(): Promise<void> {
    const top = [...this.root.querySelectorAll('dialog')].at(-1) ?? this.root;
    const form = this.filled?.isConnected ? this.filled.form : top.querySelector('form');
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await this.settle();
  }
}
