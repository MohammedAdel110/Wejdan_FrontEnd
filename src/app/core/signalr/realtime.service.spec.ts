import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore, CurrentUserDto } from '../auth';
import { LanguageService, TranslocoBundleLoader } from '../i18n';
import { OrderCreatedEvent } from './realtime.models';
import {
  RealtimeService,
  SIGNALR_CONNECTION_FACTORY,
  SignalRHubConnectionLike,
} from './realtime.service';

class FakeHubConnection implements SignalRHubConnectionLike {
  readonly handlers = new Map<string, (...args: unknown[]) => void>();
  reconnectingCb?: (error?: Error) => void;
  reconnectedCb?: (connectionId?: string) => void;
  closeCb?: (error?: Error) => void;

  started = false;
  stopped = false;
  startCalls = 0;
  stopCalls = 0;

  on(methodName: string, newMethod: (...args: unknown[]) => void): void {
    this.handlers.set(methodName, newMethod);
  }

  off(methodName: string): void {
    this.handlers.delete(methodName);
  }

  onreconnecting(callback: (error?: Error) => void): void {
    this.reconnectingCb = callback;
  }

  onreconnected(callback: (connectionId?: string) => void): void {
    this.reconnectedCb = callback;
  }

  onclose(callback: (error?: Error) => void): void {
    this.closeCb = callback;
  }

  async start(): Promise<void> {
    this.startCalls += 1;
    this.started = true;
    this.stopped = false;
  }

  async stop(): Promise<void> {
    this.stopCalls += 1;
    this.stopped = true;
    this.started = false;
  }

  emit(methodName: string, ...args: unknown[]): void {
    this.handlers.get(methodName)?.(...args);
  }
}

const ADMIN_USER: CurrentUserDto = {
  id: '33333333-3333-3333-3333-333333333333',
  email: 'curator@wejdan.eg',
  fullName: 'Curator Admin',
  phone: '01099998888',
  role: 'StoreAdmin',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

describe('RealtimeService (SignalR /hubs/notifications)', () => {
  let fakeHub: FakeHubConnection;
  let capturedUrl: string | undefined;
  let authStore: AuthStore;
  let realtime: RealtimeService;
  let toastService: ToastService;
  let router: Router;
  let transloco: TranslocoService;
  let languageService: LanguageService;

  beforeEach(async () => {
    fakeHub = new FakeHubConnection();
    capturedUrl = undefined;

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'en/sign-in', children: [] },
          { path: 'en/staff/sign-in', children: [] },
          { path: 'en/admin/orders', children: [] },
        ]),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SIGNALR_CONNECTION_FACTORY,
          useValue: (url: string) => {
            capturedUrl = url;
            return fakeHub;
          },
        },
      ],
    });

    authStore = TestBed.inject(AuthStore);
    toastService = TestBed.inject(ToastService);
    router = TestBed.inject(Router);
    transloco = TestBed.inject(TranslocoService);
    languageService = TestBed.inject(LanguageService);

    await firstValueFrom(transloco.load('en'));
    languageService.applyLanguage('en', false);
    toastService.clear();

    realtime = TestBed.inject(RealtimeService);
  });

  afterEach(() => {
    toastService.clear();
  });

  it('connects to /hubs/notifications when authenticated and emits typed hub events + reconnected$', async () => {
    authStore.setAuthenticatedUser(ADMIN_USER);
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(capturedUrl).toBe('/hubs/notifications');
    expect(fakeHub.startCalls).toBe(1);
    expect(realtime.connectionState()).toBe('connected');

    const receivedOrders: OrderCreatedEvent[] = [];
    realtime.orderCreated$.subscribe((ev) => receivedOrders.push(ev));

    fakeHub.emit('orderCreated', {
      orderId: 'ord-1',
      number: 'WJ-2026-0001',
      total: 18500,
      method: 'Online',
    });

    expect(receivedOrders.length).toBe(1);
    expect(receivedOrders[0]?.number).toBe('WJ-2026-0001');

    let reconnectedId: string | undefined;
    realtime.reconnected$.subscribe((id) => {
      reconnectedId = id;
    });
    fakeHub.reconnectingCb?.();
    expect(realtime.connectionState()).toBe('reconnecting');
    fakeHub.reconnectedCb?.('conn-42');
    expect(realtime.connectionState()).toBe('connected');
    expect(reconnectedId).toBe('conn-42');
  });

  it('handles sessionRevoked immediately: clears AuthStore, stops hub, shows toast, and navigates to sign-in', async () => {
    authStore.setAuthenticatedUser(ADMIN_USER);
    await router.navigateByUrl('/en/admin/orders');
    TestBed.tick();
    await Promise.resolve();

    const navigateSpy = vi.spyOn(router, 'navigate');
    let revokedTriggered = false;
    realtime.sessionRevoked$.subscribe(() => {
      revokedTriggered = true;
    });

    fakeHub.emit('sessionRevoked');
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(revokedTriggered).toBe(true);
    expect(authStore.isAuthenticated()).toBe(false);
    expect(authStore.status()).toBe('anonymous');
    expect(fakeHub.stopCalls).toBeGreaterThanOrEqual(1);
    expect(realtime.connectionState()).toBe('disconnected');
    expect(toastService.toasts().length).toBe(1);
    expect(toastService.toasts()[0]?.variant).toBe('warning');
    expect(navigateSpy).toHaveBeenCalledWith(['/', 'en', 'staff', 'sign-in']);
  });
});
