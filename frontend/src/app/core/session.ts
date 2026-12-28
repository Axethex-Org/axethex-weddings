import { Injectable, signal } from '@angular/core';
import { AuthClient, type AuthError } from '@supabase/auth-js';

import type { PublicConfig } from './models';

type Client = InstanceType<typeof AuthClient>;
/** The two links we send: one confirms an address, one leads to a new password. */
export type EmailLink = 'email' | 'recovery';

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Check them and try again.",
  email_not_confirmed: 'Confirm your email first. The link is in the message we sent you.',
  weak_password: 'Choose a longer password, with at least 8 characters.',
  over_request_rate_limit: 'Too many tries. Wait a minute, then try again.',
  over_email_send_rate_limit: "We've sent several emails already. Try again in an hour.",
  otp_expired: 'This link was already used, or it has expired.',
  email_address_invalid: 'Check your email address.',
  signup_disabled: "We aren't taking new accounts at the moment.",
  same_password: 'Choose a password you haven’t used here before.',
};

function check(error: AuthError | null): void {
  if (error) {
    throw new Error(MESSAGES[error.code ?? ''] ?? "That didn't work. Try again in a moment.");
  }
}

/** Who is signed in, through Supabase Auth. */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly userId = signal<string | null>(null);
  readonly environment = signal('');
  private client?: Promise<Client>;

  /** Find out whether someone is already signed in. */
  async restore(): Promise<boolean> {
    const auth = await this.auth();
    const { data } = await auth.getSession();
    this.userId.set(data.session?.user.id ?? null);
    return data.session !== null;
  }

  /** Return a token for the API, refreshed if it was about to expire. */
  async token(): Promise<string | null> {
    const { data } = await (await this.auth()).getSession();
    return data.session?.access_token ?? null;
  }

  async signIn(email: string, password: string): Promise<void> {
    check((await (await this.auth()).signInWithPassword({ email, password })).error);
    await this.restore();
  }

  /** Create an account. The person still has to confirm their email address. */
  async signUp(name: string, email: string, password: string): Promise<void> {
    const options = { data: { display_name: name }, emailRedirectTo: `${location.origin}/weddings` };
    check((await (await this.auth()).signUp({ email, password, options })).error);
  }

  /** Send the email that confirms an address again. */
  async resend(email: string): Promise<void> {
    const options = { emailRedirectTo: `${location.origin}/weddings` };
    check((await (await this.auth()).resend({ type: 'signup', email, options })).error);
  }

  /** Use the secret from an email's link, which signs its owner in. */
  async confirm(secret: string, type: EmailLink): Promise<void> {
    check((await (await this.auth()).verifyOtp({ token_hash: secret, type })).error);
    await this.restore();
  }

  async sendPasswordLink(email: string): Promise<void> {
    const redirectTo = `${location.origin}/new-password`;
    check((await (await this.auth()).resetPasswordForEmail(email, { redirectTo })).error);
  }

  async changePassword(password: string): Promise<void> {
    check((await (await this.auth()).updateUser({ password })).error);
  }

  /** Sign out here. This works even when the server has already ended the session. */
  async signOut(): Promise<void> {
    await (await this.auth()).signOut({ scope: 'local' });
    this.userId.set(null);
  }

  private auth(): Promise<Client> {
    this.client ??= this.connect().catch((error: unknown) => {
      this.client = undefined;
      throw error;
    });
    return this.client;
  }

  private async connect(): Promise<Client> {
    const reply = await fetch('/api/v1/config');
    if (!reply.ok) throw new Error('The site is having trouble. Try again in a moment.');
    const config = (await reply.json()) as PublicConfig;
    this.environment.set(config.environment);
    const client = new AuthClient({
      url: `${config.supabase_url}/auth/v1`,
      headers: { apikey: config.supabase_publishable_key },
      storageKey: 'axethex-weddings-session',
    });
    client.onAuthStateChange((_, session) => this.userId.set(session?.user.id ?? null));
    return client;
  }
}
