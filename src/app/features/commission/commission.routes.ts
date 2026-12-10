import { Routes } from '@angular/router';
import { RoleNames } from '../../core/api';
import { authGuard, profileCompleteGuard, roleGuard } from '../../core/guards';

export const COMMISSION_ROUTES: Routes = [
  {
    path: 'new',
    canActivate: [authGuard, roleGuard([RoleNames.Customer]), profileCompleteGuard],
    loadComponent: () =>
      import('./pages/new-commission/new-commission.page').then(
        (m) => m.NewCommissionPageComponent,
      ),
  },
  {
    path: '',
    redirectTo: 'new',
    pathMatch: 'full',
  },
];
