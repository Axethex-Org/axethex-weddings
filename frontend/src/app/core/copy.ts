import type { Notices } from './notices';

/** Copy some words, and say so. */
export async function copyText(text: string, notices: Notices, done = 'Link copied.'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notices.say(done);
  } catch {
    notices.say("Your browser didn't let us copy it. Select it and copy it yourself.");
  }
}

/** Return an address that opens WhatsApp with a message, for the reader to send. */
export function whatsappLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
