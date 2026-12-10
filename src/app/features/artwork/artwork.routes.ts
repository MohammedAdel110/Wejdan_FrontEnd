import { Routes } from '@angular/router';

export const ARTWORK_ROUTES: Routes = [
  {
    path: ':slug',
    loadComponent: () =>
      import('./pages/artwork-detail.page').then((m) => m.ArtworkDetailPageComponent),
  },
];
