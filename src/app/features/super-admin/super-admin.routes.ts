import { Routes } from '@angular/router';

export const SUPER_ADMIN_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/overview/super-overview.page').then((m) => m.SuperOverviewPageComponent),
  },
  {
    path: 'staff',
    loadComponent: () =>
      import('./pages/staff/super-staff.page').then((m) => m.SuperStaffPageComponent),
  },
  { path: 'admins', redirectTo: 'staff', pathMatch: 'full' },
  {
    path: 'customers',
    loadComponent: () =>
      import('./pages/customers/super-customers.page').then((m) => m.SuperCustomersPageComponent),
  },
  {
    path: 'blacklist',
    loadComponent: () =>
      import('./pages/blacklist/super-blacklist.page').then((m) => m.SuperBlacklistPageComponent),
  },
  {
    path: 'reviews',
    loadComponent: () =>
      import('./pages/reviews/super-reviews.page').then((m) => m.SuperReviewsPageComponent),
  },
  {
    path: 'audit',
    loadComponent: () =>
      import('./pages/audit/super-audit.page').then((m) => m.SuperAuditPageComponent),
  },
];
