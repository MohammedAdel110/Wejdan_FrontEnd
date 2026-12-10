import { Routes } from '@angular/router';

export const ACCOUNT_ROUTES: Routes = [
  { path: '', redirectTo: 'profile', pathMatch: 'full' },
  {
    path: 'profile',
    loadComponent: () => import('./pages/profile/profile.page').then((m) => m.ProfilePageComponent),
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./orders/pages/orders-list/orders-list.page').then((m) => m.OrdersListPageComponent),
  },
  {
    path: 'orders/:id',
    loadComponent: () =>
      import('./orders/pages/order-detail/order-detail.page').then(
        (m) => m.OrderDetailPageComponent,
      ),
  },
  {
    path: 'commissions',
    loadComponent: () =>
      import('./commissions/pages/commissions-list/commissions-list.page').then(
        (m) => m.CommissionsListPageComponent,
      ),
  },
  {
    path: 'commissions/:id',
    loadComponent: () =>
      import('./commissions/pages/commission-detail/commission-detail.page').then(
        (m) => m.CommissionDetailPageComponent,
      ),
  },
  {
    path: 'notifications',
    loadComponent: () =>
      import('./notifications/pages/notifications.page').then((m) => m.NotificationsPageComponent),
  },
];
