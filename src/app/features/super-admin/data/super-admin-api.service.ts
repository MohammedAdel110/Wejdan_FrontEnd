import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService, type PagedResponse } from '../../../core/api';
import type {
  AddBlacklistEntryRequest,
  AdminReviewDto,
  AuditLogDto,
  AuditLogSearchParams,
  BanCustomerRequest,
  BlacklistEntryDto,
  BlacklistSearchParams,
  CodBlockRequest,
  CustomerDetailDto,
  CustomerFlagDto,
  CustomerSearchParams,
  CustomerSummaryDto,
  FlagCustomerRequest,
  InviteStoreAdminRequest,
  ResolveFlagRequest,
  ReviewModerationSearchParams,
  StaffActionReasonRequest,
  StoreAdminSummaryDto,
  UnbanCustomerRequest,
  UpdateStoreAdminRequest,
} from './super-admin.models';

/**
 * Typed HTTP client for all Super Admin Governance endpoints (`/api/v1/super/*`).
 * Verified directly against `SuperStoreAdminsController`, `SuperCustomersController`,
 * `SuperBlacklistController`, `SuperReviewsController`, and `SuperAuditLogsController`.
 */
@Injectable({ providedIn: 'root' })
export class SuperAdminApiService {
  private readonly api = inject(ApiClientService);

  // ---------------- Store Admins ----------------

  listStoreAdmins(): Observable<readonly StoreAdminSummaryDto[]> {
    return this.api.get<readonly StoreAdminSummaryDto[]>('/super/store-admins');
  }

  getStoreAdmin(id: string): Observable<StoreAdminSummaryDto> {
    return this.api.get<StoreAdminSummaryDto>(`/super/store-admins/${encodeURIComponent(id)}`);
  }

  inviteStoreAdmin(body: InviteStoreAdminRequest): Observable<StoreAdminSummaryDto> {
    return this.api.post<StoreAdminSummaryDto, InviteStoreAdminRequest>(
      '/super/store-admins',
      body,
    );
  }

  updateStoreAdmin(id: string, body: UpdateStoreAdminRequest): Observable<StoreAdminSummaryDto> {
    return this.api.put<StoreAdminSummaryDto, UpdateStoreAdminRequest>(
      `/super/store-admins/${encodeURIComponent(id)}`,
      body,
    );
  }

  activateStoreAdmin(
    id: string,
    body?: StaffActionReasonRequest,
  ): Observable<StoreAdminSummaryDto> {
    return this.api.post<StoreAdminSummaryDto, StaffActionReasonRequest>(
      `/super/store-admins/${encodeURIComponent(id)}/activate`,
      body ?? {},
    );
  }

  deactivateStoreAdmin(
    id: string,
    body?: StaffActionReasonRequest,
  ): Observable<StoreAdminSummaryDto> {
    return this.api.post<StoreAdminSummaryDto, StaffActionReasonRequest>(
      `/super/store-admins/${encodeURIComponent(id)}/deactivate`,
      body ?? {},
    );
  }

  resetStoreAdminTwoFactor(
    id: string,
    body?: StaffActionReasonRequest,
  ): Observable<StoreAdminSummaryDto> {
    return this.api.post<StoreAdminSummaryDto, StaffActionReasonRequest>(
      `/super/store-admins/${encodeURIComponent(id)}/reset-2fa`,
      body ?? {},
    );
  }

  // ---------------- Customers, Flags, COD Block & Bans ----------------

  listCustomers(params: CustomerSearchParams = {}): Observable<PagedResponse<CustomerSummaryDto>> {
    return this.api.get<PagedResponse<CustomerSummaryDto>>('/super/customers', {
      params: {
        q: params.q,
        status: params.status ?? undefined,
        isFlagged: params.isFlagged ?? undefined,
        codBlocked: params.codBlocked ?? undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
      },
    });
  }

  getCustomer(id: string): Observable<CustomerDetailDto> {
    return this.api.get<CustomerDetailDto>(`/super/customers/${encodeURIComponent(id)}`);
  }

  flagCustomer(id: string, body: FlagCustomerRequest): Observable<CustomerFlagDto> {
    return this.api.post<CustomerFlagDto, FlagCustomerRequest>(
      `/super/customers/${encodeURIComponent(id)}/flags`,
      body,
    );
  }

  resolveCustomerFlag(
    customerId: string,
    flagId: string,
    body: ResolveFlagRequest,
  ): Observable<CustomerFlagDto> {
    return this.api.post<CustomerFlagDto, ResolveFlagRequest>(
      `/super/customers/${encodeURIComponent(customerId)}/flags/${encodeURIComponent(flagId)}/resolve`,
      body,
    );
  }

  setCustomerCodBlock(id: string, body: CodBlockRequest): Observable<CustomerDetailDto> {
    return this.api.post<CustomerDetailDto, CodBlockRequest>(
      `/super/customers/${encodeURIComponent(id)}/cod-block`,
      body,
    );
  }

  banCustomer(id: string, body: BanCustomerRequest): Observable<CustomerDetailDto> {
    return this.api.post<CustomerDetailDto, BanCustomerRequest>(
      `/super/customers/${encodeURIComponent(id)}/ban`,
      body,
    );
  }

  unbanCustomer(id: string, body: UnbanCustomerRequest): Observable<CustomerDetailDto> {
    return this.api.post<CustomerDetailDto, UnbanCustomerRequest>(
      `/super/customers/${encodeURIComponent(id)}/unban`,
      body,
    );
  }

  // ---------------- Blacklist Registry ----------------

  listBlacklist(params: BlacklistSearchParams = {}): Observable<PagedResponse<BlacklistEntryDto>> {
    return this.api.get<PagedResponse<BlacklistEntryDto>>('/super/blacklist', {
      params: {
        type: params.type ?? undefined,
        includeRemoved: params.includeRemoved ?? false,
        q: params.q,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
      },
    });
  }

  addBlacklistEntry(body: AddBlacklistEntryRequest): Observable<BlacklistEntryDto> {
    return this.api.post<BlacklistEntryDto, AddBlacklistEntryRequest>('/super/blacklist', body);
  }

  removeBlacklistEntry(id: string, reason?: string): Observable<BlacklistEntryDto> {
    return this.api.delete<BlacklistEntryDto>(`/super/blacklist/${encodeURIComponent(id)}`, {
      params: { reason: reason || undefined },
    });
  }

  // ---------------- Reviews Moderation ----------------

  listReviews(
    params: ReviewModerationSearchParams = {},
  ): Observable<PagedResponse<AdminReviewDto>> {
    return this.api.get<PagedResponse<AdminReviewDto>>('/super/reviews', {
      params: {
        artworkId: params.artworkId,
        customerId: params.customerId,
        visibility: params.visibility ?? undefined,
        rating: params.rating ?? undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
      },
    });
  }

  hideReview(id: string, reason: string): Observable<AdminReviewDto> {
    return this.api.post<AdminReviewDto, { reason: string }>(
      `/super/reviews/${encodeURIComponent(id)}/hide`,
      { reason },
    );
  }

  restoreReview(id: string, reason?: string): Observable<AdminReviewDto> {
    return this.api.post<AdminReviewDto, { reason?: string }>(
      `/super/reviews/${encodeURIComponent(id)}/restore`,
      reason ? { reason } : {},
    );
  }

  softDeleteReview(id: string, reason: string): Observable<AdminReviewDto> {
    return this.api.delete<AdminReviewDto>(`/super/reviews/${encodeURIComponent(id)}`, {
      params: { reason },
    });
  }

  // ---------------- Immutable Audit Log ----------------

  listAuditLogs(params: AuditLogSearchParams = {}): Observable<PagedResponse<AuditLogDto>> {
    return this.api.get<PagedResponse<AuditLogDto>>('/super/audit-logs', {
      params: {
        actorId: params.actorId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        fromUtc: params.fromUtc,
        toUtc: params.toUtc,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
      },
    });
  }
}
