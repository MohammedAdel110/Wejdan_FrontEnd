import { Routes } from '@angular/router';
import { RoleNames } from '../../core/api';
import { authGuard, roleGuard } from '../../core/guards';

export const AUTH_ROUTES: Routes = [
  {
    path: 'sign-in',
    loadComponent: () =>
      import('./pages/sign-in/customer-sign-in.page').then((m) => m.CustomerSignInPageComponent),
  },
  {
    path: 'staff/sign-in',
    loadComponent: () =>
      import('./pages/staff-sign-in/staff-sign-in.page').then((m) => m.StaffSignInPageComponent),
  },
  {
    path: 'staff/accept-invite',
    loadComponent: () =>
      import('./pages/staff-accept-invite/staff-accept-invite.page').then(
        (m) => m.StaffAcceptInvitePageComponent,
      ),
  },
  {
    path: 'onboarding',
    canActivate: [authGuard, roleGuard([RoleNames.Customer])],
    loadComponent: () =>
      import('./pages/onboarding/onboarding.page').then((m) => m.OnboardingPageComponent),
  },
];
