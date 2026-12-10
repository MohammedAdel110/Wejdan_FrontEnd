import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/dashboard/admin-dashboard.page').then((m) => m.AdminDashboardPageComponent),
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./pages/orders-list/admin-orders-list.page').then(
        (m) => m.AdminOrdersListPageComponent,
      ),
  },
  {
    path: 'orders/:id',
    loadComponent: () =>
      import('./pages/order-detail/admin-order-detail.page').then(
        (m) => m.AdminOrderDetailPageComponent,
      ),
  },
  {
    path: 'commissions',
    loadComponent: () =>
      import('./pages/commissions-list/admin-commissions-list.page').then(
        (m) => m.AdminCommissionsListPageComponent,
      ),
  },
  {
    path: 'commissions/:id',
    loadComponent: () =>
      import('./pages/commission-detail/admin-commission-detail.page').then(
        (m) => m.AdminCommissionDetailPageComponent,
      ),
  },
  {
    path: 'artworks',
    loadComponent: () =>
      import('./pages/artworks-list/admin-artworks-list.page').then(
        (m) => m.AdminArtworksListPageComponent,
      ),
  },
  {
    path: 'artworks/new',
    loadComponent: () =>
      import('./pages/artwork-editor/admin-artwork-editor.page').then(
        (m) => m.AdminArtworkEditorPageComponent,
      ),
  },
  {
    path: 'artworks/:id',
    loadComponent: () =>
      import('./pages/artwork-editor/admin-artwork-editor.page').then(
        (m) => m.AdminArtworkEditorPageComponent,
      ),
  },
  {
    path: 'categories',
    loadComponent: () =>
      import('./pages/categories/admin-categories.page').then(
        (m) => m.AdminCategoriesPageComponent,
      ),
  },
  {
    path: 'mediums',
    loadComponent: () =>
      import('./pages/mediums/admin-mediums.page').then((m) => m.AdminMediumsPageComponent),
  },
  {
    path: 'promos',
    loadComponent: () =>
      import('./pages/promos/admin-promos.page').then((m) => m.AdminPromosPageComponent),
  },
  {
    path: 'shipping',
    loadComponent: () =>
      import('./pages/shipping/admin-shipping.page').then((m) => m.AdminShippingPageComponent),
  },
  {
    path: 'storefront',
    loadComponent: () =>
      import('./pages/storefront/admin-storefront.page').then(
        (m) => m.AdminStorefrontPageComponent,
      ),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./pages/settings/admin-settings.page').then((m) => m.AdminSettingsPageComponent),
  },
];
