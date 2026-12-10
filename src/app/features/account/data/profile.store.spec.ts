import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { vi } from 'vitest';
import { RoleNames } from '../../../core/api';
import { AuthStore } from '../../../core/auth';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../../core/i18n';
import { errorInterceptor } from '../../../core/interceptors';
import { RealtimeService, SIGNALR_CONNECTION_FACTORY } from '../../../core/signalr';
import { ConfirmDialogService } from '../../../shared/ui';
import { AddressDto } from './profile-api.models';
import { ProfileStore } from './profile.store';

describe('ProfileStore (FR-AUTH-05 & FR-AUTH-06)', () => {
  let store: ProfileStore;
  let authStore: AuthStore;
  let realtime: RealtimeService;
  let confirmDialog: ConfirmDialogService;
  let router: Router;
  let httpMock: HttpTestingController;

  const sampleAddress: AddressDto = {
    id: 'addr-1',
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    city: 'Zamalek',
    street: '26th of July St',
    building: '12',
    floor: '4',
    apartment: '8',
    landmark: null,
    isDefault: true,
  };

  const secondaryAddress: AddressDto = {
    ...sampleAddress,
    id: 'addr-2',
    city: 'New Cairo',
    street: '90th St',
    isDefault: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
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

    store = TestBed.inject(ProfileStore);
    authStore = TestBed.inject(AuthStore);
    realtime = TestBed.inject(RealtimeService);
    confirmDialog = TestBed.inject(ConfirmDialogService);
    router = TestBed.inject(Router);
    httpMock = TestBed.inject(HttpTestingController);

    authStore.setAuthenticatedUser({
      id: 'cust-1',
      email: 'collector@wejdan.art',
      fullName: 'Heba',
      phone: '01012345678',
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      isFlagged: false,
      codBlocked: false,
    });
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  };

  afterEach(() => {
    httpMock.verify();
  });

  it('updates profile via PUT /api/v1/me/profile and refreshes AuthStore', async () => {
    const updatePromise = store.updateProfile({
      fullName: 'Heba El-Masry',
      phone: '01112345678',
      preferredLanguage: 'en',
    });

    const req = httpMock.expectOne('/api/v1/me/profile');
    expect(req.request.method).toBe('PUT');
    req.flush({
      id: 'cust-1',
      email: 'collector@wejdan.art',
      fullName: 'Heba El-Masry',
      phone: '01112345678',
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      isFlagged: false,
      codBlocked: false,
    });

    const res = await updatePromise;
    expect(res.ok).toBe(true);
    expect(authStore.user()?.fullName).toBe('Heba El-Masry');
    expect(authStore.user()?.phone).toBe('01112345678');
  });

  it('supports address creation, set default, and guarded delete confirmation', async () => {
    // Create address
    const createPromise = store.createAddress({
      governorateId: 'gov-cairo',
      city: 'New Cairo',
      street: '90th St',
      building: '12',
      floor: '4',
      apartment: '8',
      landmark: null,
      isDefault: false,
    });

    httpMock.expectOne('/api/v1/me/addresses').flush(secondaryAddress);
    await flushMicrotasks();
    httpMock.expectOne('/api/v1/me/addresses').flush([sampleAddress, secondaryAddress]);
    await flushMicrotasks();
    httpMock.expectOne('/api/v1/auth/me').flush(authStore.user());

    const created = await createPromise;
    expect(created.ok).toBe(true);
    expect(store.addresses().length).toBe(2);

    // Set default
    const defaultPromise = store.setDefaultAddress(secondaryAddress);
    const putReq = httpMock.expectOne('/api/v1/me/addresses/addr-2');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.isDefault).toBe(true);
    putReq.flush({ ...secondaryAddress, isDefault: true });
    await flushMicrotasks();
    httpMock.expectOne('/api/v1/me/addresses').flush([
      { ...sampleAddress, isDefault: false },
      { ...secondaryAddress, isDefault: true },
    ]);

    expect(await defaultPromise).toBe(true);

    // Delete canceled by confirmation dialog
    vi.spyOn(confirmDialog, 'confirm').mockResolvedValueOnce(false);
    expect(await store.deleteAddress(secondaryAddress)).toBe(false);
    httpMock.expectNone('/api/v1/me/addresses/addr-2');

    // Delete confirmed
    vi.spyOn(confirmDialog, 'confirm').mockResolvedValueOnce(true);
    const delPromise = store.deleteAddress(secondaryAddress);
    await flushMicrotasks();
    const delReq = httpMock.expectOne('/api/v1/me/addresses/addr-2');
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);
    await flushMicrotasks();
    httpMock.expectOne('/api/v1/me/addresses').flush([sampleAddress]);
    await flushMicrotasks();
    httpMock.expectOne('/api/v1/auth/me').flush(authStore.user());

    expect(await delPromise).toBe(true);
    expect(store.addresses().length).toBe(1);
  });

  it('signs out of current device and all devices, clearing AuthStore and stopping RealtimeService', async () => {
    const disconnectSpy = vi.spyOn(realtime, 'disconnect').mockResolvedValue();
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    // Current device sign out
    const logoutPromise = store.signOutCurrentDevice();
    const logoutReq = httpMock.expectOne('/api/v1/auth/logout');
    expect(logoutReq.request.method).toBe('POST');
    logoutReq.flush(null);
    await logoutPromise;

    expect(authStore.isAuthenticated()).toBe(false);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith(['/', 'en'], { replaceUrl: true });

    // Re-authenticate & test logout-all with confirmation
    authStore.setAuthenticatedUser({
      id: 'cust-1',
      email: 'collector@wejdan.art',
      fullName: 'Heba',
      phone: '01012345678',
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      isFlagged: false,
      codBlocked: false,
    });

    vi.spyOn(confirmDialog, 'confirm').mockResolvedValueOnce(true);
    const logoutAllPromise = store.signOutAllDevices();
    await flushMicrotasks();
    const logoutAllReq = httpMock.expectOne('/api/v1/auth/logout-all');
    expect(logoutAllReq.request.method).toBe('POST');
    logoutAllReq.flush(null);
    await logoutAllPromise;

    expect(authStore.isAuthenticated()).toBe(false);
    expect(disconnectSpy).toHaveBeenCalledTimes(2);
  });
});
