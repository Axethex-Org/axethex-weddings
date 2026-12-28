import { ApiError, explain } from '../../core/api';
import type { Language } from '../invitations/invitation-card';

/** The backend writes in English. These are the same messages for people reading Hindi. */
const HINDI: Record<string, string> = {
  bad_link: 'यह लिंक सही नहीं है। कृपया परिवार से पूरा लिंक दोबारा माँगें।',
  link_revoked: 'यह लिंक बंद कर दिया गया है। कृपया परिवार से पूछें।',
  link_expired: 'इस लिंक का समय समाप्त हो गया है।',
  not_ready: 'यह निमंत्रण अभी तैयार नहीं है।',
  replies_closed: 'उत्तर देने का समय समाप्त हो गया है। कृपया परिवार को फ़ोन करें।',
};

export function publicError(error: unknown, language: Language): string {
  if (language === 'en') return explain(error);
  const code = error instanceof ApiError ? error.code : '';
  return HINDI[code] ?? 'कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश करें।';
}
