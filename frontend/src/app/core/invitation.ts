/** Remembers an invitation while someone creates their account. */
const KEY = 'axethex-weddings-invitation';

export function keepInvitation(token: string): void {
  localStorage.setItem(KEY, token);
}

export function keptInvitation(): string | null {
  return localStorage.getItem(KEY);
}

export function forgetInvitation(): void {
  localStorage.removeItem(KEY);
}
