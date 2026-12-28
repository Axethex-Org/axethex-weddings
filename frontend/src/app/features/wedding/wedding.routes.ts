import type { Routes } from '@angular/router';

import { WeddingShell } from './wedding-shell';

export const weddingRoutes: Routes = [
  {
    path: '',
    component: WeddingShell,
    children: [
      {
        path: '',
        title: 'Your wedding',
        loadComponent: () => import('./overview').then((m) => m.OverviewPage),
      },
      {
        path: 'edit',
        title: 'Edit wedding',
        loadComponent: () => import('./edit-wedding').then((m) => m.EditWedding),
      },
      {
        path: 'traditions',
        title: 'Traditions',
        loadComponent: () => import('../traditions/traditions').then((m) => m.TraditionsPage),
      },
      {
        path: 'calendar',
        title: 'Calendar',
        loadComponent: () => import('../calendar/calendar').then((m) => m.CalendarPage),
      },
      {
        path: 'people',
        title: 'People',
        loadComponent: () => import('../people/people').then((m) => m.People),
      },
      {
        path: 'preparations',
        title: 'Preparations',
        loadComponent: () => import('../preparations/preparations').then((m) => m.PreparationsPage),
      },
      {
        path: 'print',
        title: 'Print the plan',
        loadComponent: () => import('../preparations/print').then((m) => m.PrintPage),
      },
      {
        path: 'invitations',
        title: 'Invitation',
        loadComponent: () => import('../invitations/invitations').then((m) => m.InvitationsPage),
      },
      {
        path: 'guests',
        title: 'Guests',
        loadComponent: () => import('../guests/guests').then((m) => m.GuestsPage),
      },
    ],
  },
];
