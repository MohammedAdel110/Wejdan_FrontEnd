import { Routes } from '@angular/router';

export const CART_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/cart/cart.page').then((m) => m.CartPageComponent),
  },
];
