import { DOCUMENT } from '@angular/common';
import {
  HttpClient,
  HttpHeaders,
  provideHttpClient,
  withInterceptors,
  withNoXsrfProtection,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, forkJoin } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore, CurrentUserDto } from '../auth';
import { AppHttpError } from '../error-handling';
import { LanguageService, TranslocoBundleLoader } from '../i18n';
import { credentialsInterceptor } from './credentials.interceptor';
import { errorInterceptor } from './error.interceptor';
import { languageInterceptor } from './language.interceptor';

const SAMPLE_CUSTOMER: CurrentUserDto = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'collector@wejdan.eg',
  fullName: 'Layla Mansour',
  phone: '01012345678',
  role: 'Customer',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

describe('Core HTTP Interceptors', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let doc: Document;
  let languageService: LanguageService;
  let authStore: AuthStore;
  let toastService: ToastService;
  let router: Router;
  let transloco: TranslocoService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'en/cart', children: [] },
          { path: 'en/admin/orders', children: [] },
          { path: 'en/sign-in', children: [] },
          { path: 'en/staff/sign-in', children: [] },
        ]),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
        provideHttpClient(
          withNoXsrfProtection(),
          withInterceptors([credentialsInterceptor, languageInterceptor, errorInterceptor]),
        ),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    doc = TestBed.inject(DOCUMENT);
    languageService = TestBed.inject(LanguageService);
    authStore = TestBed.inject(AuthStore);
    toastService = TestBed.inject(ToastService);
    router = TestBed.inject(Router);
    transloco = TestBed.inject(TranslocoService);

    // Clear XSRF-TOKEN cookie before each test
    doc.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';

    await firstValueFrom(transloco.load('en'));
    await firstValueFrom(transloco.load('ar'));
    languageService.applyLanguage('en', false);
    toastService.clear();
  });

  afterEach(() => {
    httpTesting.verify();
    doc.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    toastService.clear();
  });

  describe('credentialsInterceptor', () => {
    it('attaches withCredentials and skips X-XSRF-TOKEN on GET requests', () => {
      http.get('/api/v1/artworks').subscribe();

      const req = httpTesting.expectOne('/api/v1/artworks');
      expect(req.request.withCredentials).toBe(true);
      expect(req.request.headers.has('X-XSRF-TOKEN')).toBe(false);
      req.flush({ items: [] });
    });

    it('reads existing XSRF-TOKEN cookie and sends X-XSRF-TOKEN on POST without fetching /auth/csrf', () => {
      doc.cookie = 'XSRF-TOKEN=cookie-token-123; path=/';

      http.post('/api/v1/cart/items', { artworkId: 'abc' }).subscribe();

      const req = httpTesting.expectOne('/api/v1/cart/items');
      expect(req.request.withCredentials).toBe(true);
      expect(req.request.headers.get('X-XSRF-TOKEN')).toBe('cookie-token-123');
      req.flush({ ok: true });
    });

    it('auto-fetches /api/v1/auth/csrf once for parallel POSTs when cookie is missing', () => {
      let completed = false;
      forkJoin([
        http.post('/api/v1/cart/items', { id: 1 }),
        http.post('/api/v1/cart/items', { id: 2 }),
      ]).subscribe(() => {
        completed = true;
      });

      // Single-flight: only ONE /api/v1/auth/csrf request must be issued
      const csrfReq = httpTesting.expectOne('/api/v1/auth/csrf');
      expect(csrfReq.request.method).toBe('GET');
      expect(csrfReq.request.withCredentials).toBe(true);

      // Simulate server setting XSRF-TOKEN cookie + returning { token }
      doc.cookie = 'XSRF-TOKEN=fresh-csrf-token; path=/';
      csrfReq.flush({ token: 'fresh-csrf-token' });

      const postReqs = httpTesting.match('/api/v1/cart/items');
      expect(postReqs.length).toBe(2);
      for (const req of postReqs) {
        expect(req.request.withCredentials).toBe(true);
        expect(req.request.headers.get('X-XSRF-TOKEN')).toBe('fresh-csrf-token');
        req.flush({ ok: true });
      }

      expect(completed).toBe(true);
    });
  });

  describe('languageInterceptor', () => {
    it('sends Accept-Language matching active LanguageService value', () => {
      languageService.applyLanguage('en', false);
      http.get('/api/v1/categories').subscribe();
      const enReq = httpTesting.expectOne('/api/v1/categories');
      expect(enReq.request.headers.get('Accept-Language')).toBe('en');
      enReq.flush([]);

      languageService.applyLanguage('ar', false);
      http.get('/api/v1/categories').subscribe();
      const arReq = httpTesting.expectOne('/api/v1/categories');
      expect(arReq.request.headers.get('Accept-Language')).toBe('ar');
      arReq.flush([]);
    });
  });

  describe('errorInterceptor', () => {
    it('normalizes RFC 9457 Problem Details and translates backend error code in EN and AR', () => {
      let caughtError: AppHttpError | undefined;
      http.post('/api/v1/cart/items', {}).subscribe({
        error: (err: AppHttpError) => {
          caughtError = err;
        },
      });

      // Satisfy CSRF first
      doc.cookie = 'XSRF-TOKEN=tok; path=/';
      httpTesting.expectOne('/api/v1/auth/csrf').flush({ token: 'tok' });

      const req = httpTesting.expectOne('/api/v1/cart/items');
      req.flush(
        {
          type: 'https://errors.artgallery.eg/artwork_unavailable',
          title: 'Conflict',
          status: 409,
          detail: 'Raw English server message',
          code: 'ARTWORK_UNAVAILABLE',
          traceId: 'trace-001',
          correlationId: 'corr-999',
          errors: { artworkId: ['Not available'] },
        },
        { status: 409, statusText: 'Conflict' },
      );

      expect(caughtError).toBeDefined();
      expect(caughtError?.status).toBe(409);
      expect(caughtError?.code).toBe('ARTWORK_UNAVAILABLE');
      expect(caughtError?.correlationId).toBe('corr-999');
      expect(caughtError?.traceId).toBe('trace-001');
      expect(caughtError?.fieldErrors['artworkId']).toEqual(['Not available']);
      expect(caughtError?.message).toContain('reserved or no longer available');

      // Now verify Arabic translation
      languageService.applyLanguage('ar', false);
      let arabicError: AppHttpError | undefined;
      http.get('/api/v1/orders/1').subscribe({
        error: (err: AppHttpError) => {
          arabicError = err;
        },
      });
      httpTesting
        .expectOne('/api/v1/orders/1')
        .flush(
          { status: 409, code: 'PRICE_CHANGED', detail: 'Price changed' },
          { status: 409, statusText: 'Conflict' },
        );
      expect(arabicError?.message).toContain('تغيّر سعر العمل');
    });

    it('clears AuthStore and redirects to sign-in on 401 for protected calls, but does NOT redirect on /auth/me', async () => {
      authStore.setAuthenticatedUser(SAMPLE_CUSTOMER);
      await router.navigateByUrl('/en/cart');
      const navigateSpy = vi.spyOn(router, 'navigate');

      // 1. Background /auth/me probe -> clears session, NO redirect
      http.get('/api/v1/auth/me').subscribe({ error: () => undefined });
      httpTesting
        .expectOne('/api/v1/auth/me')
        .flush({ status: 401, code: 'UNAUTHORIZED' }, { status: 401, statusText: 'Unauthorized' });

      expect(authStore.status()).toBe('anonymous');
      expect(navigateSpy).not.toHaveBeenCalled();

      // 2. Normal API call returning 401 -> clears session AND redirects to /:lang/sign-in?returnUrl=...
      authStore.setAuthenticatedUser(SAMPLE_CUSTOMER);
      http.get('/api/v1/orders').subscribe({ error: () => undefined });
      httpTesting
        .expectOne('/api/v1/orders')
        .flush({ status: 401, code: 'UNAUTHORIZED' }, { status: 401, statusText: 'Unauthorized' });

      expect(authStore.status()).toBe('anonymous');
      expect(navigateSpy).toHaveBeenCalledWith(['/', 'en', 'sign-in'], {
        queryParams: { returnUrl: '/en/cart' },
      });
    });

    it('parses Retry-After on 429 and displays a localized rate-limit warning toast', () => {
      let caughtError: AppHttpError | undefined;
      http.get('/api/v1/artworks').subscribe({
        error: (err: AppHttpError) => {
          caughtError = err;
        },
      });

      httpTesting.expectOne('/api/v1/artworks').flush(
        { status: 429, code: 'RATE_LIMITED', detail: 'Too many requests.' },
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: new HttpHeaders({ 'Retry-After': '45' }),
        },
      );

      expect(caughtError?.status).toBe(429);
      expect(caughtError?.retryAfterSeconds).toBe(45);
      expect(toastService.toasts().length).toBe(1);
      expect(toastService.toasts()[0]?.variant).toBe('warning');
      expect(toastService.toasts()[0]?.message).toContain('45');
    });

    it('displays a localized error toast on 403 Forbidden', () => {
      http.get('/api/v1/admin/orders').subscribe({ error: () => undefined });

      httpTesting
        .expectOne('/api/v1/admin/orders')
        .flush(
          { status: 403, code: 'FORBIDDEN', detail: 'Forbidden' },
          { status: 403, statusText: 'Forbidden' },
        );

      expect(toastService.toasts().length).toBe(1);
      expect(toastService.toasts()[0]?.variant).toBe('error');
    });
  });
});
