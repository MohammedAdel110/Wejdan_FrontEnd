import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { EditionType, RoleNames } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  TranslocoBundleLoader,
} from '../../../../core/i18n';
import { errorInterceptor } from '../../../../core/interceptors';
import { SIGNALR_CONNECTION_FACTORY } from '../../../../core/signalr';
import { ToastService } from '../../../../shared/ui';
import { CartStore, GUEST_CART_STORAGE_KEY } from '../../../cart/data';
import { GOOGLE_CLIENT_ID_RESOLVER } from '../../data';
import { CustomerSignInPageComponent } from './customer-sign-in.page';

describe('CustomerSignInPageComponent (FR-AUTH-01)', () => {
  let httpMock: HttpTestingController;
  let router: Router;
  let authStore: AuthStore;
  let cartStore: CartStore;
  let toastService: ToastService;

  const setup = async (returnUrl: string | null = null) => {
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);

    TestBed.configureTestingModule({
      imports: [CustomerSignInPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTransloco({
          config: {
            availableLangs: [...SUPPORTED_LANGUAGES],
            defaultLang: DEFAULT_LANGUAGE,
            fallbackLang: DEFAULT_LANGUAGE,
          },
          loader: TranslocoBundleLoader,
        }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}),
            },
          },
        },
        {
          provide: GOOGLE_CLIENT_ID_RESOLVER,
          useValue: () => 'CHANGE_ME.apps.googleusercontent.com',
        },
        {
          provide: SIGNALR_CONNECTION_FACTORY,
          useValue: () => ({
            on: () => undefined,
            off: () => undefined,
            onreconnecting: () => undefined,
            onreconnected: () => undefined,
            onclose: () => undefined,
            start: () => Promise.resolve(),
            stop: () => Promise.resolve(),
          }),
        },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    authStore = TestBed.inject(AuthStore);
    cartStore = TestBed.inject(CartStore);
    toastService = TestBed.inject(ToastService);

    authStore.clearSession();
    await firstValueFrom(TestBed.inject(TranslocoService).load('en'));
  };

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  };

  afterEach(() => {
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    httpMock.verify();
  });

  it('exchanges Google ID token, merges guest cart with warning toast, and redirects to onboarding when incomplete', async () => {
    await setup('/en/checkout');
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const toastWarnSpy = vi.spyOn(toastService, 'warning');

    await cartStore.addItem({
      artworkId: 'art-1',
      slug: 'nile-blue',
      title: 'Nile Blue',
      editionType: EditionType.Original,
      variantId: null,
      variantLabel: null,
      widthCm: 50,
      heightCm: 70,
      isFramed: true,
      unitPrice: 12000,
      availableStock: 1,
      coverThumbUrl: null,
    });
    expect(cartStore.itemCount()).toBe(1);

    const fixture = TestBed.createComponent(CustomerSignInPageComponent);
    const component = fixture.componentInstance;

    const signInPromise = component.handleGoogleCredential('mock-google-id-token');

    const googleReq = httpMock.expectOne('/api/v1/auth/google');
    expect(googleReq.request.method).toBe('POST');
    expect(googleReq.request.body).toEqual({
      idToken: 'mock-google-id-token',
      preferredLanguage: 'en',
    });
    googleReq.flush({
      user: {
        id: 'u-1',
        email: 'layla@example.com',
        fullName: 'Layla Mansour',
        phone: null,
        role: RoleNames.Customer,
        preferredLanguage: 'en',
        profileCompleted: false,
        needsOnboarding: true,
        isFlagged: false,
        codBlocked: false,
      },
      needsOnboarding: true,
    });

    await flushMicrotasks();
    const csrfReq = httpMock.expectOne('/api/v1/auth/csrf');
    csrfReq.flush({ token: 'fresh-xsrf' });

    await flushMicrotasks();
    const mergeReq = httpMock.expectOne('/api/v1/me/cart/merge');
    expect(mergeReq.request.method).toBe('POST');
    expect(mergeReq.request.body).toEqual({
      items: [{ artworkId: 'art-1', variantId: null, isFramed: true, quantity: 1 }],
    });
    mergeReq.flush({
      cartId: 'cart-1',
      items: [],
      subtotal: 0,
      totalQuantity: 0,
      hasWarnings: true,
      warnings: [
        {
          cartItemId: null,
          artworkId: 'art-1',
          code: 'ARTWORK_UNAVAILABLE',
          message: 'Sold',
          oldPrice: null,
          newPrice: null,
          availableStock: 0,
        },
      ],
    });

    await signInPromise;

    expect(authStore.isAuthenticated()).toBe(true);
    expect(cartStore.guestItems().length).toBe(0);
    expect(toastWarnSpy).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith(['/', 'en', 'onboarding'], {
      queryParams: { returnUrl: '/en/checkout' },
      replaceUrl: true,
    });
  });

  it('redirects completed customer to validated returnUrl after Google sign-in', async () => {
    await setup('/en/checkout');
    const navByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CustomerSignInPageComponent);
    const signInPromise = fixture.componentInstance.handleGoogleCredential('valid-token');

    httpMock.expectOne('/api/v1/auth/google').flush({
      user: {
        id: 'u-2',
        email: 'omar@example.com',
        fullName: 'Omar Hassan',
        phone: '01012345678',
        role: RoleNames.Customer,
        preferredLanguage: 'en',
        profileCompleted: true,
        needsOnboarding: false,
        isFlagged: false,
        codBlocked: false,
      },
      needsOnboarding: false,
    });

    await flushMicrotasks();
    httpMock.expectOne('/api/v1/auth/csrf').flush({ token: 'xsrf-2' });

    await signInPromise;

    expect(navByUrlSpy).toHaveBeenCalledWith('/en/checkout', { replaceUrl: true });
  });

  it('shows neutral access-denied feedback for blacklisted accounts without leaking matched field (BR-04/BR-06)', async () => {
    await setup(null);
    const fixture = TestBed.createComponent(CustomerSignInPageComponent);
    const signInPromise = fixture.componentInstance.handleGoogleCredential('banned-token');

    httpMock.expectOne('/api/v1/auth/google').flush(
      {
        status: 403,
        code: 'ACCESS_DENIED',
        detail: 'Access is not permitted.',
      },
      { status: 403, statusText: 'Forbidden' },
    );

    await signInPromise;
    fixture.detectChanges();

    const alertText = fixture.nativeElement.querySelector('.auth-alert__text')?.textContent?.trim();
    expect(alertText).toBe('Access to this account is not permitted.');
    expect(authStore.isAuthenticated()).toBe(false);
  });
});
