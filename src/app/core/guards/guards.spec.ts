import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { RoleNames } from '../api';
import { AuthStore, CurrentUserDto } from '../auth';
import { TranslocoBundleLoader } from '../i18n';
import { authGuard } from './auth.guard';
import { profileCompleteGuard } from './profile-complete.guard';
import { roleGuard } from './role.guard';

const COMPLETE_CUSTOMER: CurrentUserDto = {
  id: '22222222-2222-2222-2222-222222222222',
  email: 'collector@wejdan.eg',
  fullName: 'Nadia Hassan',
  phone: '01012345678',
  role: 'Customer',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

const INCOMPLETE_CUSTOMER: CurrentUserDto = {
  ...COMPLETE_CUSTOMER,
  phone: null,
  profileCompleted: false,
  needsOnboarding: true,
};

const STORE_ADMIN: CurrentUserDto = {
  ...COMPLETE_CUSTOMER,
  role: 'StoreAdmin',
};

describe('Auth & Authorization Route Guards', () => {
  let authStore: AuthStore;
  let router: Router;
  let httpTesting: HttpTestingController;

  const dummyRoute = {} as ActivatedRouteSnapshot;
  const makeState = (url: string) => ({ url }) as RouterStateSnapshot;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    authStore = TestBed.inject(AuthStore);
    router = TestBed.inject(Router);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('authGuard waits for /auth/me probe when status is unknown and redirects anonymous customer to sign-in', async () => {
    const resultPromise = TestBed.runInInjectionContext(() =>
      authGuard(dummyRoute, makeState('/en/account/orders')),
    ) as Promise<boolean | UrlTree>;

    const meReq = httpTesting.expectOne('/api/v1/auth/me');
    meReq.flush({ status: 401, code: 'UNAUTHORIZED' }, { status: 401, statusText: 'Unauthorized' });

    const result = await resultPromise;
    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe(
      '/en/sign-in?returnUrl=%2Fen%2Faccount%2Forders',
    );
  });

  it('authGuard redirects anonymous visitor on /admin route to staff sign-in', async () => {
    authStore.clearSession();

    const result = await TestBed.runInInjectionContext(() =>
      authGuard(dummyRoute, makeState('/ar/admin/orders')),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe(
      '/ar/staff/sign-in?returnUrl=%2Far%2Fadmin%2Forders',
    );
  });

  it('roleGuard allows matching role and redirects mismatched role to /:lang/forbidden', async () => {
    authStore.setAuthenticatedUser(COMPLETE_CUSTOMER);

    const allowed = await TestBed.runInInjectionContext(() =>
      roleGuard([RoleNames.Customer])(dummyRoute, makeState('/en/account')),
    );
    expect(allowed).toBe(true);

    const forbidden = await TestBed.runInInjectionContext(() =>
      roleGuard([RoleNames.StoreAdmin])(dummyRoute, makeState('/en/admin')),
    );
    expect(forbidden instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(forbidden as UrlTree)).toBe('/en/forbidden');

    authStore.setAuthenticatedUser(STORE_ADMIN);
    const adminAllowed = await TestBed.runInInjectionContext(() =>
      roleGuard([RoleNames.StoreAdmin])(dummyRoute, makeState('/en/admin')),
    );
    expect(adminAllowed).toBe(true);
  });

  it('profileCompleteGuard redirects incomplete customer to /:lang/onboarding and allows complete customer', async () => {
    authStore.setAuthenticatedUser(INCOMPLETE_CUSTOMER);

    const onboardingTree = await TestBed.runInInjectionContext(() =>
      profileCompleteGuard(dummyRoute, makeState('/en/checkout')),
    );
    expect(onboardingTree instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(onboardingTree as UrlTree)).toBe(
      '/en/onboarding?returnUrl=%2Fen%2Fcheckout',
    );

    authStore.setAuthenticatedUser(COMPLETE_CUSTOMER);
    const allowed = await TestBed.runInInjectionContext(() =>
      profileCompleteGuard(dummyRoute, makeState('/en/checkout')),
    );
    expect(allowed).toBe(true);
  });
});
