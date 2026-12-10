import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from '../auth/auth.store';
import { LanguageService } from '../i18n/language.service';
import { GALLERY_API_CONTRACT } from '../interceptors/backend-contract';
import {
  CommissionSubmittedEvent,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
  PaymentAnomalyEvent,
  PaymentConfirmedEvent,
  QuoteReceivedEvent,
  RealtimeConnectionState,
  RealtimeNotificationEvent,
} from './realtime.models';

/**
 * Minimal hub client interface matching `@microsoft/signalr`'s `HubConnection`
 * so unit tests can inject a lightweight fake connection without live sockets.
 */
export interface SignalRHubConnectionLike {
  on(methodName: string, newMethod: (...args: unknown[]) => void): void;
  off(methodName: string): void;
  onreconnecting(callback: (error?: Error) => void): void;
  onreconnected(callback: (connectionId?: string) => void): void;
  onclose(callback: (error?: Error) => void): void;
  start(): Promise<void>;
  stop(): Promise<void>;
}

const RECONNECT_DELAYS_MS = [0, 2000, 5000, 10000, 30000];

export type SignalRConnectionFactory = (
  hubUrl: string,
) => SignalRHubConnectionLike | Promise<SignalRHubConnectionLike>;

export const SIGNALR_CONNECTION_FACTORY = new InjectionToken<SignalRConnectionFactory>(
  'SIGNALR_CONNECTION_FACTORY',
  {
    providedIn: 'root',
    factory:
      () =>
      async (hubUrl: string): Promise<SignalRHubConnectionLike> => {
        const { HubConnectionBuilder, LogLevel } = await import('@microsoft/signalr');
        return new HubConnectionBuilder()
          .withUrl(hubUrl, {
            withCredentials: true,
          })
          .withAutomaticReconnect(RECONNECT_DELAYS_MS)
          .configureLogging(LogLevel.Warning)
          .build();
      },
  },
);

/**
 * Browser-only SignalR realtime service connected to `/hubs/notifications` (SRS 10.4).
 * - Automatically connects when `AuthStore.isAuthenticated()` becomes true.
 * - Disconnects cleanly on sign-out or destroy.
 * - Emits typed streams for all 8 domain events + `sessionRevoked` + `reconnected$`.
 * - Immediately handles `sessionRevoked`: clears auth, stops hub, notifies user, navigates to sign-in.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly authStore = inject(AuthStore);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly languageService = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly connectionFactory = inject(SIGNALR_CONNECTION_FACTORY);
  private readonly destroyRef = inject(DestroyRef);

  private connection: SignalRHubConnectionLike | null = null;
  private connecting = false;
  private isHandlingRevocation = false;

  private readonly _connectionState = signal<RealtimeConnectionState>('disconnected');
  readonly connectionState = this._connectionState.asReadonly();

  private readonly orderCreatedSubject = new Subject<OrderCreatedEvent>();
  private readonly commissionSubmittedSubject = new Subject<CommissionSubmittedEvent>();
  private readonly orderStatusChangedSubject = new Subject<OrderStatusChangedEvent>();
  private readonly quoteReceivedSubject = new Subject<QuoteReceivedEvent>();
  private readonly paymentConfirmedSubject = new Subject<PaymentConfirmedEvent>();
  private readonly paymentAnomalySubject = new Subject<PaymentAnomalyEvent>();
  private readonly metricsInvalidatedSubject = new Subject<void>();
  private readonly notificationAddedSubject = new Subject<RealtimeNotificationEvent>();
  private readonly sessionRevokedSubject = new Subject<void>();
  private readonly reconnectedSubject = new Subject<string | undefined>();

  readonly orderCreated$ = this.orderCreatedSubject.asObservable();
  readonly commissionSubmitted$ = this.commissionSubmittedSubject.asObservable();
  readonly orderStatusChanged$ = this.orderStatusChangedSubject.asObservable();
  readonly quoteReceived$ = this.quoteReceivedSubject.asObservable();
  readonly paymentConfirmed$ = this.paymentConfirmedSubject.asObservable();
  readonly paymentAnomaly$ = this.paymentAnomalySubject.asObservable();
  readonly metricsInvalidated$ = this.metricsInvalidatedSubject.asObservable();
  readonly notificationAdded$ = this.notificationAddedSubject.asObservable();
  readonly sessionRevoked$ = this.sessionRevokedSubject.asObservable();
  readonly reconnected$ = this.reconnectedSubject.asObservable();

  constructor() {
    effect(() => {
      const authenticated = this.authStore.isAuthenticated();
      if (!this.isBrowser) {
        return;
      }

      if (authenticated) {
        void this.connect();
      } else {
        void this.disconnect();
      }
    });

    this.destroyRef.onDestroy(() => {
      void this.disconnect();
      this.orderCreatedSubject.complete();
      this.commissionSubmittedSubject.complete();
      this.orderStatusChangedSubject.complete();
      this.quoteReceivedSubject.complete();
      this.paymentConfirmedSubject.complete();
      this.paymentAnomalySubject.complete();
      this.metricsInvalidatedSubject.complete();
      this.notificationAddedSubject.complete();
      this.sessionRevokedSubject.complete();
      this.reconnectedSubject.complete();
    });
  }

  async connect(): Promise<void> {
    if (!this.isBrowser || this.connection || this.connecting) {
      return;
    }

    this.connecting = true;
    this.isHandlingRevocation = false;
    this._connectionState.set('connecting');

    let hub: SignalRHubConnectionLike;
    try {
      hub = await this.connectionFactory(GALLERY_API_CONTRACT.notificationsHubPath);
    } catch {
      this.connecting = false;
      this._connectionState.set('disconnected');
      return;
    }

    if (!this.authStore.isAuthenticated()) {
      this.connecting = false;
      this._connectionState.set('disconnected');
      return;
    }

    this.connection = hub;
    this.connecting = false;

    this.bindHandlers(hub);

    hub.onreconnecting(() => {
      this._connectionState.set('reconnecting');
    });

    hub.onreconnected((connectionId) => {
      this._connectionState.set('connected');
      this.reconnectedSubject.next(connectionId);
    });

    hub.onclose(() => {
      if (this.connection === hub) {
        this._connectionState.set('disconnected');
        this.connection = null;
      }
    });

    try {
      await hub.start();
      if (this.connection === hub) {
        this._connectionState.set('connected');
      }
    } catch {
      if (this.connection === hub) {
        this._connectionState.set('disconnected');
        this.connection = null;
      }
    }
  }

  async disconnect(): Promise<void> {
    const active = this.connection;
    if (!active) {
      this._connectionState.set('disconnected');
      return;
    }

    this.connection = null;
    this._connectionState.set('disconnected');

    try {
      await active.stop();
    } catch {
      // Ignore disconnect errors when socket was already aborted by server
    }
  }

  private bindHandlers(hub: SignalRHubConnectionLike): void {
    hub.on('orderCreated', (payload) => {
      this.orderCreatedSubject.next(payload as OrderCreatedEvent);
    });

    hub.on('commissionSubmitted', (payload) => {
      this.commissionSubmittedSubject.next(payload as CommissionSubmittedEvent);
    });

    hub.on('orderStatusChanged', (payload) => {
      this.orderStatusChangedSubject.next(payload as OrderStatusChangedEvent);
    });

    hub.on('quoteReceived', (payload) => {
      this.quoteReceivedSubject.next(payload as QuoteReceivedEvent);
    });

    hub.on('paymentConfirmed', (payload) => {
      this.paymentConfirmedSubject.next(payload as PaymentConfirmedEvent);
    });

    hub.on('paymentAnomaly', (payload) => {
      this.paymentAnomalySubject.next(payload as PaymentAnomalyEvent);
    });

    hub.on('metricsInvalidated', () => {
      this.metricsInvalidatedSubject.next();
    });

    hub.on('notificationAdded', (payload) => {
      this.notificationAddedSubject.next(payload as RealtimeNotificationEvent);
    });

    hub.on('sessionRevoked', () => {
      void this.handleSessionRevoked();
    });
  }

  private async handleSessionRevoked(): Promise<void> {
    if (this.isHandlingRevocation) {
      return;
    }
    this.isHandlingRevocation = true;

    this.sessionRevokedSubject.next();
    this.authStore.clearSession();
    await this.disconnect();

    this.toastService.warning(this.transloco.translate('errors.SESSION_REVOKED'), {
      title: this.transloco.translate('errors.titles.sessionEnded'),
      durationMs: 7000,
    });

    const lang = this.languageService.lang();
    const isStaffArea = /^\/(?:en|ar)\/(?:admin|super)(?:\/|$)/.test(
      this.router.url.split('?')[0] ?? '',
    );
    const target = isStaffArea ? ['/', lang, 'staff', 'sign-in'] : ['/', lang, 'sign-in'];
    await this.router.navigate(target);
  }
}
