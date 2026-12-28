import type { components } from './api-types';

type Schemas = components['schemas'];

/** The backend always fills in what a request may leave out. */
type Full<T> = T extends (infer Item)[]
  ? Full<Item>[]
  : T extends object
    ? { [Key in keyof T]-?: Full<Exclude<T[Key], undefined>> }
    : T;

export type Wedding = Full<Schemas['Wedding']>;
export type WeddingDetails = Omit<Full<Schemas['NewWedding']>, 'adults_agree'>;
export type Traditions = Full<Schemas['Traditions']>;
export type TraditionContext = Full<Schemas['TraditionContext']>;
export type Overview = Full<Schemas['Overview']>;
export type Person = Full<Schemas['Person']>;
export type Preview = Full<Schemas['Preview']>;
export type MemberInvitation = Full<Schemas['MemberInvitation']>;
export type NewMemberInvitation = Full<Schemas['NewMemberInvitation']>;
export type EventPage = Full<Schemas['EventPage']>;
export type NotificationPage = Full<Schemas['NotificationPage']>;
export type MutedKinds = Full<Schemas['MutedKinds']>;
export type Profile = Full<Schemas['Profile']>;
export type SignedInPlace = Full<Schemas['Session']>;
export type PublicConfig = Full<Schemas['PublicConfig']>;
export type Ceremony = Full<Schemas['Ceremony']>;
export type Detail = Full<Schemas['Detail']>;
export type DetailKind = Detail['kind'];
export type DetailVersion = Full<Schemas['DetailVersion']>;
export type Review = Full<Schemas['Review']>;
export type ReviewRequest = Full<Schemas['ReviewRequest']>;
export type ReviewLink = Full<Schemas['ReviewLink']>;
export type ReviewPage = Full<Schemas['ReviewPage']>;
export type Calendar = Full<Schemas['Calendar']>;
export type WeddingEvent = Full<Schemas['CalendarEvent']>;
export type Preparations = Full<Schemas['Preparations']>;
export type Helper = Full<Schemas['Helper']>;
export type CeremonyRole = Full<Schemas['CeremonyRole']>;
export type CeremonyItem = Full<Schemas['CeremonyItem']>;
export type Task = Full<Schemas['Task']>;
export type Allowance = Full<Schemas['Allowance']>;
export type Draft = Full<Schemas['Draft']>;
export type SuggestedCeremony = Full<Schemas['SuggestedCeremony']>;
export type SuggestedDetail = Full<Schemas['SuggestedDetail']>;
export type SuggestedTask = Full<Schemas['SuggestedTask']>;
export type GuestList = Full<Schemas['GuestList']>;
export type Household = Full<Schemas['Household']>;
export type GuestGroup = Full<Schemas['GuestGroup']>;
export type GuestCounts = Full<Schemas['GuestCounts']>;
export type FilePreview = Full<Schemas['FilePreview']>;
export type Invitation = Full<Schemas['Invitation']>;
export type InvitationDetails = Omit<
  Invitation,
  'version' | 'status' | 'approved_by' | 'approved_at' | 'to_do' | 'fingerprint'
>;
export type InvitationWords = Full<Schemas['InvitationWords']>;
export type ShareLink = Full<Schemas['ShareLink']>;
export type GuestPage = Full<Schemas['GuestPage']>;
export type Reply = Full<Schemas['Reply']>;
export type Answer = Full<Schemas['Answer']>;
export type Totals = Full<Schemas['Totals']>;
