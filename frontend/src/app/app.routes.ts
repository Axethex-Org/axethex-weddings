import type { Routes } from '@angular/router';

import { signedIn, signedOut } from './core/guards';

const auth = () => import('./features/account/sign-in').then((m) => m.SignIn);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'AxeThex Weddings',
    canActivate: [signedOut],
    loadComponent: () => import('./features/account/welcome').then((m) => m.Welcome),
  },
  { path: 'sign-in', title: 'Sign in', loadComponent: auth, canActivate: [signedOut], data: { mode: 'in' } },
  {
    path: 'sign-up',
    title: 'Create an account',
    loadComponent: auth,
    canActivate: [signedOut],
    data: { mode: 'up' },
  },
  { path: 'forgot-password', title: 'Forgot your password?', loadComponent: auth, data: { mode: 'forgot' } },
  {
    path: 'new-password',
    title: 'Choose a new password',
    loadComponent: auth,
    canActivate: [signedIn],
    data: { mode: 'new' },
  },
  {
    path: 'confirm',
    title: 'Confirm your email',
    loadComponent: () => import('./features/account/confirm').then((m) => m.Confirm),
  },
  {
    path: 'unsubscribe',
    title: 'Turn off emails',
    loadComponent: () => import('./features/account/unsubscribe').then((m) => m.Unsubscribe),
  },
  {
    path: 'join',
    title: 'Help with a wedding',
    loadComponent: () => import('./features/weddings/join').then((m) => m.Join),
  },
  {
    path: 'i',
    title: 'Your invitation',
    loadComponent: () => import('./features/public/guest-page').then((m) => m.GuestInvitation),
  },
  {
    path: 'review',
    title: 'Your family traditions',
    loadComponent: () => import('./features/public/review-page').then((m) => m.ReviewPageForElders),
  },
  {
    path: 'about',
    title: 'About this pilot',
    loadComponent: () => import('./features/account/about').then((m) => m.About),
  },
  {
    path: 'weddings',
    title: 'Your weddings',
    canActivate: [signedIn],
    loadComponent: () => import('./features/weddings/wedding-list').then((m) => m.WeddingList),
  },
  {
    path: 'weddings/new',
    title: 'New wedding',
    canActivate: [signedIn],
    loadComponent: () => import('./features/weddings/new-wedding').then((m) => m.NewWedding),
  },
  {
    path: 'weddings/:weddingId',
    canActivate: [signedIn],
    loadChildren: () => import('./features/wedding/wedding.routes').then((m) => m.weddingRoutes),
  },
  {
    path: 'notifications',
    title: 'Notifications',
    canActivate: [signedIn],
    loadComponent: () => import('./features/profile/notifications').then((m) => m.Notifications),
  },
  {
    path: 'profile',
    title: 'Your profile',
    canActivate: [signedIn],
    loadComponent: () => import('./features/profile/profile').then((m) => m.ProfilePage),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./features/account/not-found').then((m) => m.NotFound),
  },
];
