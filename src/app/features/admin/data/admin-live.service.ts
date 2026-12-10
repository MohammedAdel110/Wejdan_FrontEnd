import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, InjectionToken, PLATFORM_ID, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { Subscription } from 'rxjs';
import { type AppLanguage, LanguageService } from '../../../core/i18n';
import { RealtimeService } from '../../../core/signalr';
import { ToastService } from '../../../shared/ui';
import type { AdminLiveEventItem } from './admin.models';

export interface AdminAudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: AudioDestinationNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
}

export type AdminAudioContextFactory = () => AdminAudioContextLike | null;

export const ADMIN_AUDIO_CONTEXT_FACTORY = new InjectionToken<AdminAudioContextFactory>(
  'ADMIN_AUDIO_CONTEXT_FACTORY',
  {
    providedIn: 'root',
    factory: () => (): AdminAudioContextLike | null => {
      if (typeof window === 'undefined') {
        return null;
      }
      const ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!ctor) {
        return null;
      }
      return new ctor();
    },
  },
);

const MAX_LIVE_EVENTS = 40;

function formatEgpForToast(amount: number, lang: AppLanguage): string {
  const hasFraction = Math.abs(amount % 1) > 0.0001;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
    useGrouping: true,
  }).format(amount);
  return lang === 'ar' ? `${formatted} ج.م` : `EGP ${formatted}`;
}

/**
 * Coordinates live SignalR event toasts, the chronological studio live feed,
 * and opt-in Web Audio API museum chime alerts (`FR-NTF-02`).
 *
 * Audio policy:
 * - Starts strictly OFF by default until the Store Admin explicitly clicks the toggle.
 * - Uses synthesized Web Audio API chimes (zero external audio asset bloat, 100% SSR-safe).
 */
@Injectable({ providedIn: 'root' })
export class AdminLiveService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly realtime = inject(RealtimeService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly audioContextFactory = inject(ADMIN_AUDIO_CONTEXT_FACTORY);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _soundEnabled = signal(false);
  private readonly _liveEvents = signal<readonly AdminLiveEventItem[]>([]);
  private readonly _active = signal(false);

  private audioCtx: AdminAudioContextLike | null = null;
  private activeCount = 0;
  private subscriptions: Subscription[] = [];
  private seq = 0;

  readonly soundEnabled = this._soundEnabled.asReadonly();
  readonly liveEvents = this._liveEvents.asReadonly();
  readonly active = this._active.asReadonly();
  readonly connectionState = this.realtime.connectionState;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.teardownSubscriptions();
    });
  }

  /**
   * Activates live SignalR subscriptions while the Store Admin shell is mounted.
   */
  activate(): void {
    this.activeCount += 1;
    if (this.activeCount > 1) {
      return;
    }

    this._active.set(true);
    this.bindSubscriptions();
  }

  /**
   * Deactivates live subscriptions when leaving the Store Admin shell.
   */
  deactivate(): void {
    if (this.activeCount <= 0) {
      return;
    }
    this.activeCount -= 1;
    if (this.activeCount === 0) {
      this._active.set(false);
      this.teardownSubscriptions();
    }
  }

  /**
   * Explicit user gesture toggle for audio chime alerts (`FR-NTF-02`).
   */
  toggleSound(): boolean {
    if (this._soundEnabled()) {
      this._soundEnabled.set(false);
      return false;
    }

    this._soundEnabled.set(true);
    this.unlockAndPlayChime('gentle');
    this.toast.info(this.transloco.translate('layouts.admin.sound.enabledToast'), {
      durationMs: 3200,
    });
    return true;
  }

  clearFeed(): void {
    this._liveEvents.set([]);
  }

  playChimeIfEnabled(tone: 'gentle' | 'alert' = 'gentle'): void {
    if (!this._soundEnabled()) {
      return;
    }
    this.unlockAndPlayChime(tone);
  }

  private bindSubscriptions(): void {
    this.teardownSubscriptions();

    this.subscriptions = [
      this.realtime.orderCreated$.subscribe((event) => {
        const lang = this.language.lang();
        const formattedTotal = formatEgpForToast(event.total, lang);
        const methodLabel =
          event.method.toLowerCase() === 'cod'
            ? this.transloco.translate('admin.orders.list.methodCod')
            : this.transloco.translate('admin.orders.list.methodOnline');

        this.pushFeedItem({
          kind: 'orderCreated',
          orderId: event.orderId,
          orderNumber: event.number,
          amount: event.total,
          method: event.method,
        });

        this.playChimeIfEnabled('gentle');
        this.toast.info(
          this.transloco.translate('admin.live.orderCreatedMsg', {
            orderNumber: event.number,
            total: formattedTotal,
            method: methodLabel,
          }),
          {
            title: this.transloco.translate('admin.live.orderCreatedTitle'),
            durationMs: 7000,
            action: {
              label: this.transloco.translate('admin.live.openOrder'),
              route: ['/', lang, 'admin', 'orders', event.orderId],
            },
          },
        );
      }),

      this.realtime.commissionSubmitted$.subscribe((event) => {
        const lang = this.language.lang();
        this.pushFeedItem({
          kind: 'commissionSubmitted',
          requestId: event.requestId,
        });

        this.playChimeIfEnabled('gentle');
        this.toast.info(this.transloco.translate('admin.live.commissionSubmittedMsg'), {
          title: this.transloco.translate('admin.live.commissionSubmittedTitle'),
          durationMs: 7000,
          action: {
            label: this.transloco.translate('admin.live.openCommission'),
            route: ['/', lang, 'admin', 'commissions', event.requestId],
          },
        });
      }),

      this.realtime.paymentConfirmed$.subscribe((event) => {
        const lang = this.language.lang();
        this.pushFeedItem({
          kind: 'paymentConfirmed',
          orderId: event.orderId,
        });

        this.toast.success(this.transloco.translate('admin.live.paymentConfirmedMsg'), {
          title: this.transloco.translate('admin.live.paymentConfirmedTitle'),
          durationMs: 5000,
          action: {
            label: this.transloco.translate('admin.live.openOrder'),
            route: ['/', lang, 'admin', 'orders', event.orderId],
          },
        });
      }),

      this.realtime.paymentAnomaly$.subscribe((event) => {
        const lang = this.language.lang();
        this.pushFeedItem({
          kind: 'paymentAnomaly',
          orderId: event.orderId,
        });

        this.playChimeIfEnabled('alert');
        const route = event.orderId
          ? (['/', lang, 'admin', 'orders', event.orderId] as const)
          : (['/', lang, 'admin'] as const);
        const actionLabel = event.orderId
          ? this.transloco.translate('admin.live.openOrder')
          : this.transloco.translate('admin.live.openDashboard');

        this.toast.error(this.transloco.translate('admin.live.paymentAnomalyMsg'), {
          title: this.transloco.translate('admin.live.paymentAnomalyTitle'),
          durationMs: 9000,
          action: {
            label: actionLabel,
            route,
          },
        });
      }),

      this.realtime.orderStatusChanged$.subscribe((event) => {
        this.pushFeedItem({
          kind: 'orderStatusChanged',
          orderId: event.orderId,
          statusText: event.status,
          paymentStatusText: event.paymentStatus,
        });
      }),
    ];
  }

  private teardownSubscriptions(): void {
    for (const sub of this.subscriptions) {
      sub.unsubscribe();
    }
    this.subscriptions = [];
  }

  private pushFeedItem(partial: Omit<AdminLiveEventItem, 'id' | 'timestampUtc'>): void {
    const item: AdminLiveEventItem = {
      ...partial,
      id: `live-${++this.seq}-${Date.now()}`,
      timestampUtc: new Date().toISOString(),
    };
    this._liveEvents.update((list) => [item, ...list].slice(0, MAX_LIVE_EVENTS));
  }

  private unlockAndPlayChime(tone: 'gentle' | 'alert'): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      if (!this.audioCtx) {
        this.audioCtx = this.audioContextFactory();
      }
      const ctx = this.audioCtx;
      if (!ctx) {
        return;
      }

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      const now = ctx.currentTime;
      if (tone === 'alert') {
        this.playBellNote(ctx, 783.99, now, 0.14, 0.24);
        this.playBellNote(ctx, 587.33, now + 0.16, 0.14, 0.32);
      } else {
        // Subtle two-tone museum gallery bell (D5 -> A5)
        this.playBellNote(ctx, 587.33, now, 0.09, 0.38);
        this.playBellNote(ctx, 880.0, now + 0.09, 0.06, 0.45);
      }
    } catch {
      // Ignore audio restrictions in headless/restricted environments
    }
  }

  private playBellNote(
    ctx: AdminAudioContextLike,
    freqHz: number,
    startTime: number,
    peakGain: number,
    durationSec: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqHz, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }
}
