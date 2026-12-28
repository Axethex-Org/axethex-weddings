import type { DetailKind } from '../../core/models';

/** What each kind of detail is called. */
export const KIND_NAMES: Record<DetailKind, string> = {
  meaning: 'What it means',
  timing: 'When it happens',
  roles: 'Who takes part',
  materials: "What's needed",
  preparations: 'What to prepare',
  attire: 'What people wear',
  food: 'Food',
  music: 'Songs and music',
  variations: 'How it varies',
  other: 'Family note',
};

export const KINDS = Object.entries(KIND_NAMES) as [DetailKind, string][];

export const ANSWER_NAMES = {
  confirm: 'Yes, this is how we do it',
  correct: 'Something needs correcting',
  different: 'Our family does it differently',
  unknown: "I don't know",
} as const;
