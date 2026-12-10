import { Routes } from '@angular/router';

export const PRIVACY_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/privacy.page').then((m) => m.PrivacyPageComponent),
  },
];
