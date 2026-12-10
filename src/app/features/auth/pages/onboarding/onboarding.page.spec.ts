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
import { OnboardingPageComponent } from './onboarding.page';

describe('OnboardingPageComponent (FR-AUTH-02 & BR-01)', () => {
  let httpMock: HttpTestingController;
  let router: Router;
  let authStore: AuthStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OnboardingPageComponent],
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
              queryParamMap: convertToParamMap({ returnUrl: '/en/checkout' }),
            },
          },
        },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    authStore = TestBed.inject(AuthStore);

    authStore.setAuthenticatedUser({
      id: 'cust-1',
      email: 'salma@example.com',
      fullName: 'Salma',
      phone: null,
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: false,
      needsOnboarding: true,
      isFlagged: false,
      codBlocked: false,
    });
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('validates BR-01 Egyptian phone (accepting Arabic-Indic digits, rejecting +20), submits profile + address, refreshes loadMe, and redirects', async () => {
    const navByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(OnboardingPageComponent);
    const component = fixture.componentInstance as unknown as {
      onboardingForm: {
        controls: { phone: { setValue: (v: string) => void; invalid: boolean; valid: boolean } };
        patchValue: (v: Record<string, string>) => void;
        invalid: boolean;
      };
      submitOnboarding: () => Promise<void>;
    };

    // Initial bootstrap fetches governorates + addresses
    await Promise.resolve();
    httpMock.expectOne('/api/v1/governorates').flush([
      {
        id: 'gov-cairo',
        code: 'CAI',
        nameEn: 'Cairo',
        nameAr: 'القاهرة',
        shippingFee: 120,
        isDeliveryEnabled: true,
        isCodEnabled: true,
        estimatedDays: 2,
      },
    ]);
    httpMock.expectOne('/api/v1/me/addresses').flush([]);

    // Reject +20 prefix per BR-01
    component.onboardingForm.controls.phone.setValue('+201012345678');
    expect(component.onboardingForm.controls.phone.invalid).toBe(true);

    // Accept Arabic-Indic digits (٠١٠١٢٣٤٥٦٧٨) and convert to Western digits on submit
    component.onboardingForm.patchValue({
      fullName: 'Salma El-Sayed',
      phone: '٠١٠١٢٣٤٥٦٧٨',
      preferredLanguage: 'en',
      governorateId: 'gov-cairo',
      city: 'Maadi',
      street: 'Road 9',
      building: '14B',
      floor: '3',
      apartment: '11',
      landmark: 'Near metro',
    });
    expect(component.onboardingForm.invalid).toBe(false);

    const submitPromise = component.submitOnboarding();

    const profileReq = httpMock.expectOne('/api/v1/me/profile');
    expect(profileReq.request.method).toBe('PUT');
    expect(profileReq.request.body).toEqual({
      fullName: 'Salma El-Sayed',
      phone: '01012345678',
      preferredLanguage: 'en',
    });
    profileReq.flush({
      id: 'cust-1',
      email: 'salma@example.com',
      fullName: 'Salma El-Sayed',
      phone: '01012345678',
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: false,
      needsOnboarding: true,
      isFlagged: false,
      codBlocked: false,
    });

    await Promise.resolve();
    const addrReq = httpMock.expectOne('/api/v1/me/addresses');
    expect(addrReq.request.method).toBe('POST');
    expect(addrReq.request.body).toEqual({
      governorateId: 'gov-cairo',
      city: 'Maadi',
      street: 'Road 9',
      building: '14B',
      floor: '3',
      apartment: '11',
      landmark: 'Near metro',
      isDefault: true,
    });
    addrReq.flush({
      id: 'addr-1',
      governorateId: 'gov-cairo',
      governorateNameEn: 'Cairo',
      governorateNameAr: 'القاهرة',
      city: 'Maadi',
      street: 'Road 9',
      building: '14B',
      floor: '3',
      apartment: '11',
      landmark: 'Near metro',
      isDefault: true,
    });

    await Promise.resolve();
    const meReq = httpMock.expectOne('/api/v1/auth/me');
    meReq.flush({
      id: 'cust-1',
      email: 'salma@example.com',
      fullName: 'Salma El-Sayed',
      phone: '01012345678',
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      isFlagged: false,
      codBlocked: false,
    });

    await submitPromise;

    expect(authStore.isProfileComplete()).toBe(true);
    expect(navByUrlSpy).toHaveBeenCalledWith('/en/checkout', { replaceUrl: true });
  });
});
