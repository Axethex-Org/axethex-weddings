import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { keptInvitation } from './invitation';
import { Session } from './session';

/** Let signed-in people in, and send everyone else to sign in. */
export const signedIn: CanActivateFn = async (route) => {
  const [session, router] = [inject(Session), inject(Router)];
  if (!(await session.restore())) return router.createUrlTree(['/sign-in']);
  const arriving = route.routeConfig?.path === 'weddings';
  return arriving && keptInvitation() ? router.createUrlTree(['/join']) : true;
};

/** Send people who are already signed in to their weddings. */
export const signedOut: CanActivateFn = async () => {
  const [session, router] = [inject(Session), inject(Router)];
  return (await session.restore()) ? router.createUrlTree(['/weddings']) : true;
};
