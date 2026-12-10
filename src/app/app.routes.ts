import { Routes } from '@angular/router';
import { RoleNames } from './core/api';
import {
  authGuard,
  languageGuard,
  profileCompleteGuard,
  roleGuard,
  rootLanguageRedirectGuard,
} from './core/guards';
import { SectionPlaceholderComponent } from './shared/ui/section-placeholder/section-placeholder.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [rootLanguageRedirectGuard],
    component: SectionPlaceholderComponent,
  },
  {
    path: ':lang',
    canActivate: [languageGuard],
    children: [
      // 1. Collector Account Shell (CSR — Customer only)
      {
        path: 'account',
        canActivate: [authGuard, roleGuard([RoleNames.Customer])],
        loadComponent: () =>
          import('./layouts/account/account-layout.component').then(
            (m) => m.AccountLayoutComponent,
          ),
        loadChildren: () =>
          import('./features/account/account.routes').then((m) => m.ACCOUNT_ROUTES),
      },

      // 2. Store Admin Studio Shell (CSR — StoreAdmin only)
      {
        path: 'admin',
        canActivate: [authGuard, roleGuard([RoleNames.StoreAdmin])],
        loadComponent: () =>
          import('./layouts/admin/admin-layout.component').then((m) => m.AdminLayoutComponent),
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },

      // 3. Super Admin Governance Shell (CSR — SuperAdmin only)
      {
        path: 'super',
        canActivate: [authGuard, roleGuard([RoleNames.SuperAdmin])],
        loadComponent: () =>
          import('./layouts/super-admin/super-admin-layout.component').then(
            (m) => m.SuperAdminLayoutComponent,
          ),
        loadChildren: () =>
          import('./features/super-admin/super-admin.routes').then((m) => m.SUPER_ADMIN_ROUTES),
      },

      // 4. Storefront Layout (Public SSR + transactional cart/checkout/auth + error views)
      {
        path: '',
        loadComponent: () =>
          import('./layouts/storefront/storefront-layout.component').then(
            (m) => m.StorefrontLayoutComponent,
          ),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadChildren: () => import('./features/home/home.routes').then((m) => m.HOME_ROUTES),
          },
          {
            path: 'store',
            loadChildren: () =>
              import('./features/catalog/catalog.routes').then((m) => m.CATALOG_ROUTES),
          },
          {
            path: 'artworks',
            loadChildren: () =>
              import('./features/artwork/artwork.routes').then((m) => m.ARTWORK_ROUTES),
          },
          {
            path: 'commission',
            loadChildren: () =>
              import('./features/commission/commission.routes').then((m) => m.COMMISSION_ROUTES),
          },
          {
            path: 'about',
            component: SectionPlaceholderComponent,
            data: { titleKey: 'nav.about' },
          },
          {
            path: 'privacy',
            loadChildren: () =>
              import('./features/privacy/privacy.routes').then((m) => m.PRIVACY_ROUTES),
          },
          {
            path: 'cart',
            loadChildren: () => import('./features/cart/cart.routes').then((m) => m.CART_ROUTES),
          },
          {
            path: 'checkout',
            canActivate: [authGuard, roleGuard([RoleNames.Customer]), profileCompleteGuard],
            loadChildren: () =>
              import('./features/checkout/checkout.routes').then((m) => m.CHECKOUT_ROUTES),
          },
          {
            path: 'payment/result',
            canActivate: [authGuard],
            loadComponent: () =>
              import('./features/checkout/pages/payment-result/payment-result.page').then(
                (m) => m.PaymentResultPageComponent,
              ),
          },
          {
            path: 'forbidden',
            loadComponent: () =>
              import('./features/errors/pages/forbidden.page').then(
                (m) => m.ForbiddenPageComponent,
              ),
          },
          {
            path: 'not-found',
            loadComponent: () =>
              import('./features/errors/pages/not-found.page').then((m) => m.NotFoundPageComponent),
          },
          {
            path: '',
            loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
          },
          {
            path: '**',
            loadComponent: () =>
              import('./features/errors/pages/not-found.page').then((m) => m.NotFoundPageComponent),
          },
        ],
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
