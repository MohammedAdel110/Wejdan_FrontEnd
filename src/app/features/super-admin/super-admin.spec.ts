import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { vi } from 'vitest';
import { BlacklistType, ReviewVisibility, UserStatus } from '../../core/api';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../core/i18n';
import { errorInterceptor } from '../../core/interceptors';
import { ConfirmDialogService } from '../../shared/ui';
import {
  type AdminReviewDto,
  type AuditLogDto,
  type BlacklistEntryDto,
  type CustomerDetailDto,
  type CustomerSummaryDto,
  type StoreAdminSummaryDto,
  SuperAuditStore,
  SuperBlacklistStore,
  SuperCustomersStore,
  SuperOverviewStore,
  SuperReviewsStore,
  SuperStaffStore,
  formatAuditJson,
} from './data';
import { SuperBlacklistPageComponent } from './pages/blacklist/super-blacklist.page';

describe('Phase F9 Super Admin Governance Panel (FE-13)', () => {
  const STAFF_1 = '11111111-1111-4111-8111-111111111111';
  const CUST_1 = '22222222-2222-4222-8222-222222222221';
  const FLAG_1 = '33333333-3333-4333-8333-333333333331';
  const BL_1 = '44444444-4444-4444-8444-444444444441';
  const REV_1 = '55555555-5555-4555-8555-555555555551';
  const ART_1 = '66666666-6666-4666-8666-666666666661';
  const AUD_1 = '77777777-7777-4777-8777-777777777771';

  let httpMock: HttpTestingController;

  const makeStaff = (overrides: Partial<StoreAdminSummaryDto> = {}): StoreAdminSummaryDto => ({
    id: STAFF_1,
    email: 'nadia@wejdan.art',
    fullName: 'Nadia Mansour',
    preferredLanguage: 'en',
    status: UserStatus.Active,
    totpEnabled: true,
    hasPendingInvite: false,
    inviteExpiresAtUtc: null,
    lastTwoFactorLoginAtUtc: '2026-12-09T12:00:00Z',
    createdAtUtc: '2026-11-01T10:00:00Z',
    ...overrides,
  });

  const makeCustomer = (overrides: Partial<CustomerSummaryDto> = {}): CustomerSummaryDto => ({
    id: CUST_1,
    email: 'collector@example.com',
    fullName: 'Omar Hassan',
    phone: '01012345678',
    preferredLanguage: 'en',
    status: UserStatus.Active,
    isFlagged: false,
    codBlocked: false,
    openFlagsCount: 0,
    totalOrdersCount: 3,
    openOrdersCount: 1,
    createdAtUtc: '2026-10-01T09:00:00Z',
    ...overrides,
  });

  const makeCustomerDetail = (overrides: Partial<CustomerDetailDto> = {}): CustomerDetailDto => ({
    id: CUST_1,
    email: 'collector@example.com',
    fullName: 'Omar Hassan',
    phone: '01012345678',
    preferredLanguage: 'en',
    status: UserStatus.Active,
    isFlagged: false,
    codBlocked: false,
    profileCompletedAtUtc: '2026-10-01T09:10:00Z',
    createdAtUtc: '2026-10-01T09:00:00Z',
    totalOrdersCount: 3,
    openOrdersCount: 1,
    openOrders: [],
    orders: [],
    flags: [],
    addresses: [],
    ...overrides,
  });

  const makeBlacklistEntry = (overrides: Partial<BlacklistEntryDto> = {}): BlacklistEntryDto => ({
    id: BL_1,
    type: BlacklistType.Phone,
    normalizedValue: '01012345678',
    reason: 'Repeated fake COD deliveries',
    sourceUserId: null,
    createdById: STAFF_1,
    createdAtUtc: '2026-12-08T10:00:00Z',
    removedAtUtc: null,
    ...overrides,
  });

  const makeReview = (overrides: Partial<AdminReviewDto> = {}): AdminReviewDto => ({
    id: REV_1,
    artworkId: ART_1,
    artworkSlug: 'nile-dusk',
    artworkTitleEn: 'Nile at Dusk',
    artworkTitleAr: 'النيل عند الغسق',
    customerId: CUST_1,
    customerName: 'Omar Hassan',
    customerEmail: 'collector@example.com',
    orderItemId: '88888888-8888-4888-8888-888888888881',
    rating: 5,
    text: 'Exquisite brushwork and museum framing.',
    visibility: ReviewVisibility.Visible,
    moderatedById: null,
    moderationReason: null,
    moderatedAtUtc: null,
    createdAtUtc: '2026-12-05T14:00:00Z',
    updatedAtUtc: '2026-12-05T14:00:00Z',
    ...overrides,
  });

  const makeAuditEntry = (overrides: Partial<AuditLogDto> = {}): AuditLogDto => ({
    id: AUD_1,
    actorId: STAFF_1,
    actorRole: 'SuperAdmin',
    action: 'CustomerBanned',
    targetType: 'User',
    targetId: CUST_1,
    reason: 'Repeated COD abuse',
    dataJson: '{"openOrdersCount":1,"addedBlacklistTypes":["Email","Phone"]}',
    ip: '197.55.12.4',
    correlationId: 'corr-1234567890ab',
    createdAtUtc: '2026-12-09T15:30:45Z',
    ...overrides,
  });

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
            reRenderOnLangChange: true,
          },
          loader: TranslocoBundleLoader,
        }),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('SuperOverviewStore aggregates live KPI counts and recent audit activity', async () => {
    const store = TestBed.inject(SuperOverviewStore);
    const loadPromise = store.load();

    httpMock.expectOne('/api/v1/super/store-admins').flush([
      makeStaff({
        id: 's-1',
        status: UserStatus.Active,
        totpEnabled: true,
        hasPendingInvite: false,
      }),
      makeStaff({
        id: 's-2',
        status: UserStatus.Active,
        totpEnabled: false,
        hasPendingInvite: true,
      }),
    ]);
    httpMock
      .expectOne((r) => r.url === '/api/v1/super/customers' && r.params.get('isFlagged') === 'true')
      .flush({ items: [], totalCount: 4, page: 1, pageSize: 1 });
    httpMock
      .expectOne(
        (r) => r.url === '/api/v1/super/customers' && r.params.get('codBlocked') === 'true',
      )
      .flush({ items: [], totalCount: 2, page: 1, pageSize: 1 });
    httpMock
      .expectOne((r) => r.url === '/api/v1/super/blacklist')
      .flush({ items: [], totalCount: 7, page: 1, pageSize: 1 });
    httpMock
      .expectOne((r) => r.url === '/api/v1/super/reviews' && r.params.get('visibility') === '1')
      .flush({ items: [], totalCount: 3, page: 1, pageSize: 1 });
    httpMock
      .expectOne((r) => r.url === '/api/v1/super/audit-logs')
      .flush({ items: [makeAuditEntry()], totalCount: 1, page: 1, pageSize: 8 });

    await loadPromise;

    expect(store.metrics()).toEqual({
      activeStoreAdmins: 1,
      pendingStoreAdminInvites: 1,
      flaggedCustomers: 4,
      codBlockedCustomers: 2,
      activeBlacklistEntries: 7,
      hiddenReviews: 3,
    });
    expect(store.recentAudit().length).toBe(1);
  });

  it('SuperStaffStore invites, deactivates (revoking sessions), activates, and resets 2FA', async () => {
    const store = TestBed.inject(SuperStaffStore);

    const invitePromise = store.invite({ email: 'new@wejdan.art', fullName: 'Salma Adel' });
    const inviteReq = httpMock.expectOne('/api/v1/super/store-admins');
    expect(inviteReq.request.method).toBe('POST');
    expect(inviteReq.request.body).toEqual({ email: 'new@wejdan.art', fullName: 'Salma Adel' });
    inviteReq.flush(
      makeStaff({
        id: STAFF_1,
        email: 'new@wejdan.art',
        fullName: 'Salma Adel',
        totpEnabled: false,
        hasPendingInvite: true,
        inviteExpiresAtUtc: '2026-12-11T10:00:00Z',
      }),
    );
    const inviteRes = await invitePromise;
    expect(inviteRes.ok).toBe(true);
    expect(store.items().length).toBe(1);

    const deactPromise = store.deactivate(STAFF_1, 'Role ended');
    const deactReq = httpMock.expectOne(`/api/v1/super/store-admins/${STAFF_1}/deactivate`);
    expect(deactReq.request.method).toBe('POST');
    expect(deactReq.request.body).toEqual({ reason: 'Role ended' });
    deactReq.flush(makeStaff({ status: UserStatus.Deactivated }));
    await deactPromise;
    expect(store.items()[0].status).toBe(UserStatus.Deactivated);

    const actPromise = store.activate(STAFF_1);
    const actReq = httpMock.expectOne(`/api/v1/super/store-admins/${STAFF_1}/activate`);
    expect(actReq.request.method).toBe('POST');
    actReq.flush(makeStaff({ status: UserStatus.Active }));
    await actPromise;
    expect(store.items()[0].status).toBe(UserStatus.Active);

    const resetPromise = store.resetTwoFactor(STAFF_1);
    const resetReq = httpMock.expectOne(`/api/v1/super/store-admins/${STAFF_1}/reset-2fa`);
    expect(resetReq.request.method).toBe('POST');
    resetReq.flush(makeStaff({ totpEnabled: false, hasPendingInvite: true }));
    await resetPromise;
    expect(store.items()[0].hasPendingInvite).toBe(true);
  });

  it('SuperCustomersStore flags, resolves flags, blocks COD, bans with blacklist toggles, and unbans', async () => {
    const store = TestBed.inject(SuperCustomersStore);

    const loadPromise = store.load({ isFlagged: true, page: 1, pageSize: 25 });
    const loadReq = httpMock.expectOne((r) => r.url === '/api/v1/super/customers');
    expect(loadReq.request.params.get('isFlagged')).toBe('true');
    loadReq.flush({ items: [makeCustomer()], totalCount: 1, page: 1, pageSize: 25 });
    await loadPromise;

    const flagPromise = store.flagCustomer(CUST_1, { reason: 'Two COD refusals' });
    const flagReq = httpMock.expectOne(`/api/v1/super/customers/${CUST_1}/flags`);
    expect(flagReq.request.method).toBe('POST');
    flagReq.flush({
      id: FLAG_1,
      userId: CUST_1,
      reason: 'Two COD refusals',
      orderId: null,
      resolvedById: null,
      resolvedAtUtc: null,
      resolution: null,
      createdAtUtc: '2026-12-09T10:00:00Z',
    });
    await flagPromise;
    expect(store.items()[0].isFlagged).toBe(true);

    const codPromise = store.setCodBlock(CUST_1, { codBlocked: true, reason: 'High risk' });
    const codReq = httpMock.expectOne(`/api/v1/super/customers/${CUST_1}/cod-block`);
    expect(codReq.request.method).toBe('POST');
    expect(codReq.request.body).toEqual({ codBlocked: true, reason: 'High risk' });
    codReq.flush(makeCustomerDetail({ codBlocked: true, isFlagged: true }));
    await codPromise;
    expect(store.items()[0].codBlocked).toBe(true);

    const banPromise = store.banCustomer(CUST_1, {
      reason: 'Fraudulent orders',
      blacklistEmail: true,
      blacklistPhone: true,
      blacklistGoogleSubject: false,
    });
    const banReq = httpMock.expectOne(`/api/v1/super/customers/${CUST_1}/ban`);
    expect(banReq.request.method).toBe('POST');
    expect(banReq.request.body).toEqual({
      reason: 'Fraudulent orders',
      blacklistEmail: true,
      blacklistPhone: true,
      blacklistGoogleSubject: false,
    });
    banReq.flush(makeCustomerDetail({ status: UserStatus.Banned }));
    await banPromise;
    expect(store.items()[0].status).toBe(UserStatus.Banned);

    const unbanPromise = store.unbanCustomer(CUST_1, { reason: 'Resolved appeal' });
    const unbanReq = httpMock.expectOne(`/api/v1/super/customers/${CUST_1}/unban`);
    expect(unbanReq.request.method).toBe('POST');
    unbanReq.flush(makeCustomerDetail({ status: UserStatus.Active }));
    await unbanPromise;
    expect(store.items()[0].status).toBe(UserStatus.Active);
  });

  it('SuperBlacklistStore adds and removes blacklist entries cleanly', async () => {
    const store = TestBed.inject(SuperBlacklistStore);

    const addPromise = store.add({
      type: BlacklistType.Phone,
      value: '01012345678',
      reason: 'Fake COD orders',
    });
    const addReq = httpMock.expectOne('/api/v1/super/blacklist');
    expect(addReq.request.method).toBe('POST');
    expect(addReq.request.body).toEqual({
      type: BlacklistType.Phone,
      value: '01012345678',
      reason: 'Fake COD orders',
    });
    addReq.flush(makeBlacklistEntry());
    const addRes = await addPromise;
    expect(addRes.ok).toBe(true);
    expect(store.items().length).toBe(1);

    const removePromise = store.remove(BL_1, false, 'Cleared');
    const removeReq = httpMock.expectOne(
      (r) => r.url === `/api/v1/super/blacklist/${BL_1}` && r.method === 'DELETE',
    );
    expect(removeReq.request.params.get('reason')).toBe('Cleared');
    removeReq.flush(makeBlacklistEntry({ removedAtUtc: '2026-12-09T12:00:00Z' }));
    await removePromise;
    expect(store.items().length).toBe(0);
  });

  it('SuperBlacklistPageComponent enforces strict BR-01 Egyptian phone validation before POST', async () => {
    const confirmSpy = vi
      .spyOn(TestBed.inject(ConfirmDialogService), 'confirm')
      .mockResolvedValue(true);
    const fixture = TestBed.createComponent(SuperBlacklistPageComponent);
    const component = fixture.componentInstance as unknown as {
      entryType: { set(v: number): void };
      entryValue: { set(v: string): void };
      entryReason: { set(v: string): void };
      valueError: () => string | null;
      submitAdd: () => Promise<void>;
    };

    // Initial constructor load
    httpMock
      .expectOne((r) => r.url === '/api/v1/super/blacklist')
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 25 });

    // Reject +20 prefix per BR-01
    component.entryType.set(BlacklistType.Phone);
    component.entryValue.set('+201012345678');
    component.entryReason.set('Abuse');
    await component.submitAdd();
    expect(component.valueError()).toBeTruthy();
    httpMock.expectNone((r) => r.url === '/api/v1/super/blacklist' && r.method === 'POST');

    // Accept Arabic-Indic digits normalized to 01012345678
    component.entryValue.set('٠١٠١٢٣٤٥٦٧٨');
    const validSubmit = component.submitAdd();
    const postReq = httpMock.expectOne(
      (r) => r.url === '/api/v1/super/blacklist' && r.method === 'POST',
    );
    expect(postReq.request.body).toEqual({
      type: BlacklistType.Phone,
      value: '01012345678',
      reason: 'Abuse',
    });
    postReq.flush(makeBlacklistEntry());
    await validSubmit;
    expect(component.valueError()).toBeNull();
    confirmSpy.mockRestore();
  });

  it('SuperReviewsStore hides, restores, and soft-deletes reviews', async () => {
    const store = TestBed.inject(SuperReviewsStore);

    const loadPromise = store.load({ visibility: ReviewVisibility.Visible, rating: 5 });
    const loadReq = httpMock.expectOne((r) => r.url === '/api/v1/super/reviews');
    expect(loadReq.request.params.get('visibility')).toBe('0');
    expect(loadReq.request.params.get('rating')).toBe('5');
    loadReq.flush({ items: [makeReview()], totalCount: 1, page: 1, pageSize: 25 });
    await loadPromise;

    const hidePromise = store.hide(REV_1, 'Profanity');
    const hideReq = httpMock.expectOne(`/api/v1/super/reviews/${REV_1}/hide`);
    expect(hideReq.request.method).toBe('POST');
    expect(hideReq.request.body).toEqual({ reason: 'Profanity' });
    hideReq.flush(
      makeReview({ visibility: ReviewVisibility.Hidden, moderationReason: 'Profanity' }),
    );
    await hidePromise;
    expect(store.items()[0].visibility).toBe(ReviewVisibility.Hidden);

    const restorePromise = store.restore(REV_1);
    const restoreReq = httpMock.expectOne(`/api/v1/super/reviews/${REV_1}/restore`);
    expect(restoreReq.request.method).toBe('POST');
    restoreReq.flush(makeReview({ visibility: ReviewVisibility.Visible, moderationReason: null }));
    await restorePromise;
    expect(store.items()[0].visibility).toBe(ReviewVisibility.Visible);

    const delPromise = store.softDelete(REV_1, 'Spam');
    const delReq = httpMock.expectOne(
      (r) => r.url === `/api/v1/super/reviews/${REV_1}` && r.method === 'DELETE',
    );
    expect(delReq.request.params.get('reason')).toBe('Spam');
    delReq.flush(makeReview({ visibility: ReviewVisibility.Deleted, moderationReason: 'Spam' }));
    await delPromise;
    expect(store.items()[0].visibility).toBe(ReviewVisibility.Deleted);
  });

  it('SuperAuditStore filters immutable audit logs and formats JSON payloads safely', async () => {
    const store = TestBed.inject(SuperAuditStore);
    const loadPromise = store.load({
      action: 'CustomerBanned',
      targetType: 'User',
      fromUtc: '2026-12-01T00:00:00.000Z',
      page: 1,
      pageSize: 25,
    });

    const req = httpMock.expectOne((r) => r.url === '/api/v1/super/audit-logs');
    expect(req.request.params.get('action')).toBe('CustomerBanned');
    expect(req.request.params.get('targetType')).toBe('User');
    expect(req.request.params.get('fromUtc')).toBe('2026-12-01T00:00:00.000Z');
    req.flush({ items: [makeAuditEntry()], totalCount: 1, page: 1, pageSize: 25 });
    await loadPromise;

    expect(store.items().length).toBe(1);
    expect(formatAuditJson(store.items()[0].dataJson)).toContain('"openOrdersCount": 1');
    expect(formatAuditJson('not-valid-json')).toBe('not-valid-json');
  });
});
