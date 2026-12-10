import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { vi } from 'vitest';
import { RoleNames } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  TranslocoBundleLoader,
} from '../../../../core/i18n';
import { errorInterceptor } from '../../../../core/interceptors';
import { SIGNALR_CONNECTION_FACTORY } from '../../../../core/signalr';
import { StaffSignInPageComponent } from './staff-sign-in.page';

describe('StaffSignInPageComponent (FR-AUTH-03)', () => {
  let httpMock: HttpTestingController;
  let router: Router;
  let authStore: AuthStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StaffSignInPageComponent],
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
              queryParamMap: convertToParamMap({}),
            },
          },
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
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('enforces 12-character password rule before submitting Step 1 credentials', async () => {
    const fixture = TestBed.createComponent(StaffSignInPageComponent);
    const component = fixture.componentInstance as unknown as {
      credentialsForm: {
        setValue: (v: { email: string; password: string }) => void;
        invalid: boolean;
      };
      submitCredentials: () => Promise<void>;
    };

    component.credentialsForm.setValue({
      email: 'admin@wejdan.art',
      password: 'Short123',
    });

    await component.submitCredentials();
    expect(component.credentialsForm.invalid).toBe(true);
    httpMock.expectNone('/api/v1/auth/staff/login');
  });

  it('transitions from Step 1 to Step 2 TOTP/Recovery verification and redirects StoreAdmin to /en/admin', async () => {
    const navByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(StaffSignInPageComponent);
    const component = fixture.componentInstance as unknown as {
      credentialsForm: { setValue: (v: { email: string; password: string }) => void };
      twoFactorForm: { setValue: (v: { code: string }) => void };
      step: () => string;
      toggleRecoveryMode: () => void;
      submitCredentials: () => Promise<void>;
      submitTwoFactor: () => Promise<void>;
    };

    component.credentialsForm.setValue({
      email: 'curator@wejdan.art',
      password: 'StrongPassword123',
    });

    const step1Promise = component.submitCredentials();
    const loginReq = httpMock.expectOne('/api/v1/auth/staff/login');
    expect(loginReq.request.method).toBe('POST');
    loginReq.flush({
      requiresTwoFactor: true,
      challengeToken: 'challenge-abc',
    });
    await step1Promise;

    expect(component.step()).toBe('two-factor');

    // Toggle to recovery code and submit
    component.toggleRecoveryMode();
    component.twoFactorForm.setValue({ code: 'ABCD-1234' });

    const step2Promise = component.submitTwoFactor();
    const tfaReq = httpMock.expectOne('/api/v1/auth/staff/2fa');
    expect(tfaReq.request.method).toBe('POST');
    expect(tfaReq.request.body).toEqual({
      challengeToken: 'challenge-abc',
      code: 'ABCD-1234',
    });
    tfaReq.flush({
      id: 'staff-1',
      email: 'curator@wejdan.art',
      fullName: 'Nadia Curator',
      phone: null,
      role: RoleNames.StoreAdmin,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      isFlagged: false,
      codBlocked: false,
    });

    await Promise.resolve();
    httpMock.expectOne('/api/v1/auth/csrf').flush({ token: 'staff-xsrf' });

    await step2Promise;

    expect(authStore.isStoreAdmin()).toBe(true);
    expect(navByUrlSpy).toHaveBeenCalledWith('/en/admin', { replaceUrl: true });
  });

  it('surfaces lockout error and countdown after repeated failed attempts (ACCOUNT_LOCKED)', async () => {
    const fixture = TestBed.createComponent(StaffSignInPageComponent);
    const component = fixture.componentInstance as unknown as {
      credentialsForm: { setValue: (v: { email: string; password: string }) => void };
      submitCredentials: () => Promise<void>;
      lockoutSeconds: () => number;
    };

    component.credentialsForm.setValue({
      email: 'owner@example.com',
      password: 'WrongPassword123',
    });

    const promise = component.submitCredentials();
    httpMock.expectOne('/api/v1/auth/staff/login').flush(
      {
        status: 429,
        code: 'ACCOUNT_LOCKED',
        detail: 'Account is temporarily locked.',
      },
      { status: 429, statusText: 'Too Many Requests' },
    );

    await promise;
    fixture.detectChanges();

    expect(component.lockoutSeconds()).toBeGreaterThan(0);
    const alert = fixture.nativeElement.querySelector('.staff-alert--lockout');
    expect(alert).toBeTruthy();
  });
});
