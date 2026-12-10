import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore, type CurrentUserDto } from '../auth';
import {
  DEFAULT_LANGUAGE,
  LanguageService,
  SUPPORTED_LANGUAGES,
  TranslocoBundleLoader,
} from '../i18n';
import { type RealtimeNotificationEvent, RealtimeService } from '../signalr';
import { NotificationFormatterService } from './notification-formatter.service';
import { type NotificationsListDto, NotificationTypes } from './notification.models';
import { NotificationsStore } from './notifications.store';

const CUSTOMER_USER: CurrentUserDto = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'nadia@wejdan.eg',
  fullName: 'Nadia Karim',
  phone: '01012345678',
  role: 'Customer',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

describe('NotificationFormatterService & NotificationsStore (FE-09: FR-NTF-01)', () => {
  let formatter: NotificationFormatterService;
  let store: NotificationsStore;
  let authStore: AuthStore;
  let languageService: LanguageService;
  let toastService: ToastService;
  let httpMock: HttpTestingController;
  let notificationAdded$: Subject<RealtimeNotificationEvent>;
  let reconnected$: Subject<string | undefined>;

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  };

  beforeEach(() => {
    notificationAdded$ = new Subject<RealtimeNotificationEvent>();
    reconnected$ = new Subject<string | undefined>();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTransloco({
          config: {
            availableLangs: [...SUPPORTED_LANGUAGES],
            defaultLang: DEFAULT_LANGUAGE,
            reRenderOnLangChange: true,
            prodMode: true,
          },
          loader: TranslocoBundleLoader,
        }),
        {
          provide: RealtimeService,
          useValue: {
            notificationAdded$: notificationAdded$.asObservable(),
            reconnected$: reconnected$.asObservable(),
          },
        },
      ],
    });

    formatter = TestBed.inject(NotificationFormatterService);
    authStore = TestBed.inject(AuthStore);
    languageService = TestBed.inject(LanguageService);
    toastService = TestBed.inject(ToastService);
    httpMock = TestBed.inject(HttpTestingController);
    store = TestBed.inject(NotificationsStore);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('formats all 8 backend NotificationTypes cleanly in both EN and AR with safe localized links', () => {
    const samples: {
      type: string;
      params: Record<string, string>;
      link: string;
      enHas: string;
      arHas: string;
    }[] = [
      {
        type: NotificationTypes.OrderCreated,
        params: { orderNumber: 'WJ-2026-0001', total: '12500.00', method: 'Online' },
        link: '/admin/orders/ord-1',
        enHas: 'WJ-2026-0001',
        arHas: 'WJ-2026-0001',
      },
      {
        type: NotificationTypes.OrderStatusChanged,
        params: { orderNumber: 'WJ-2026-0002', status: 'Ready', paymentStatus: 'PartiallyPaid' },
        link: '/account/orders/ord-2',
        enHas: 'Ready for Shipping',
        arHas: 'جاهز للشحن',
      },
      {
        type: NotificationTypes.PaymentConfirmed,
        params: { orderNumber: 'WJ-2026-0003', amount: '4000.00', purpose: 'Deposit' },
        link: '/account/orders/ord-3',
        enHas: 'Commission deposit',
        arHas: 'عربون اللوحة المخصصة',
      },
      {
        type: NotificationTypes.PaymentAnomaly,
        params: { reasonCode: 'AMOUNT_MISMATCH', amount: '1200.00' },
        link: '/admin/payments/anomalies',
        enHas: 'AMOUNT_MISMATCH',
        arHas: 'AMOUNT_MISMATCH',
      },
      {
        type: NotificationTypes.CommissionSubmitted,
        params: { requestId: 'abcdef12-3456-7890-abcd-ef1234567890' },
        link: '/admin/commissions/req-1',
        enHas: '#ABCDEF12',
        arHas: '#ABCDEF12',
      },
      {
        type: NotificationTypes.QuoteReceived,
        params: { requestId: 'req-2', version: '2', price: '18000.00', days: '21' },
        link: '/account/commissions/req-2',
        enHas: '21 days',
        arHas: '21 يوماً',
      },
      {
        type: NotificationTypes.CustomerFlagged,
        params: { customerName: 'Karim', reason: 'Multiple COD cancellations' },
        link: '/super/customers/usr-1',
        enHas: 'Karim',
        arHas: 'Karim',
      },
      {
        type: NotificationTypes.BannedCustomerOpenOrders,
        params: { customerName: 'Sami', openOrdersCount: '2' },
        link: '/admin/orders',
        enHas: '2 open order(s)',
        arHas: '2 طلب مفتوح',
      },
    ];

    for (const sample of samples) {
      const en = formatter.format(
        {
          type: sample.type,
          paramsJson: JSON.stringify(sample.params),
          link: sample.link,
          title: '',
          body: '',
        },
        'en',
      );
      const ar = formatter.format(
        {
          type: sample.type,
          paramsJson: JSON.stringify(sample.params),
          link: sample.link,
          title: '',
          body: '',
        },
        'ar',
      );

      expect(en.body).toContain(sample.enHas);
      expect(ar.body).toContain(sample.arHas);
      expect(en.resolvedLink).toBe(`/en${sample.link}`);
      expect(ar.resolvedLink).toBe(`/ar${sample.link}`);
    }

    // Rejects external / unsafe links
    expect(formatter.resolveLink('https://evil.example/phish', 'en')).toBeNull();
    expect(formatter.resolveLink('//evil.example', 'ar')).toBeNull();
    expect(formatter.resolveLink('/en/account/orders/1', 'ar')).toBe('/ar/account/orders/1');
  });

  it('bootstraps on sign-in, increments unread count on SignalR notificationAdded, marks read/all-read, and clears on logout', async () => {
    const toastSpy = vi.spyOn(toastService, 'info');
    languageService.applyLanguage('ar', false);
    authStore.setAuthenticatedUser(CUSTOMER_USER);
    TestBed.flushEffects();

    const initialReq = httpMock.expectOne('/api/v1/me/notifications?page=1&pageSize=20');
    const initialBody: NotificationsListDto = {
      items: [
        {
          id: 'ntf-1',
          type: NotificationTypes.OrderStatusChanged,
          title: 'Order Status Updated',
          body: 'Order WJ-2026-0001 status changed to Shipped.',
          paramsJson: JSON.stringify({ orderNumber: 'WJ-2026-0001', status: 'Shipped' }),
          link: '/account/orders/ord-1',
          isRead: false,
          readAtUtc: null,
          createdAtUtc: '2026-12-10T08:00:00Z',
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
      unreadCount: 1,
    };
    initialReq.flush(initialBody);
    await flushMicrotasks();

    expect(store.unreadCount()).toBe(1);
    expect(store.badgeLabel()).toBe('1');

    // Live SignalR notificationAdded increments unread count & emits localized Arabic toast
    notificationAdded$.next({
      id: 'ntf-2',
      type: NotificationTypes.QuoteReceived,
      title: 'Quote',
      body: 'Quote body',
      paramsJson: JSON.stringify({ requestId: 'req-9', version: '1', price: '15000', days: '14' }),
      link: '/account/commissions/req-9',
      isRead: false,
      readAtUtc: null,
      createdAtUtc: '2026-12-10T09:00:00Z',
    });

    expect(store.unreadCount()).toBe(2);
    expect(store.items()[0]?.id).toBe('ntf-2');
    expect(toastSpy).toHaveBeenCalledWith(
      expect.stringContaining('14 يوماً'),
      expect.objectContaining({ title: 'عرض سعر لطلبك المخصص' }),
    );

    // Mark single notification as read
    const markOnePromise = store.markAsRead('ntf-2');
    const markOneReq = httpMock.expectOne('/api/v1/me/notifications/read');
    expect(markOneReq.request.body).toEqual({ notificationId: 'ntf-2', markAll: false });
    markOneReq.flush({ updatedCount: 1, unreadCount: 1 });
    await markOnePromise;
    expect(store.unreadCount()).toBe(1);
    expect(store.items()[0]?.isRead).toBe(true);

    // Mark all as read
    const markAllPromise = store.markAllAsRead();
    const markAllReq = httpMock.expectOne('/api/v1/me/notifications/read');
    expect(markAllReq.request.body).toEqual({ notificationId: null, markAll: true });
    markAllReq.flush({ updatedCount: 1, unreadCount: 0 });
    await markAllPromise;
    expect(store.unreadCount()).toBe(0);
    expect(store.hasUnread()).toBe(false);

    // Sign out clears all notification state
    authStore.clearSession();
    TestBed.flushEffects();
    expect(store.items().length).toBe(0);
    expect(store.unreadCount()).toBe(0);
  });
});
