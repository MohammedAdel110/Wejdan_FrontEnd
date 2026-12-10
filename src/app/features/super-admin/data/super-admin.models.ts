import {
  BlacklistType,
  type BlacklistTypeValue,
  type CancelReasonCodeValue,
  type OrderStatusValue,
  type OrderTypeValue,
  type PaymentMethodValue,
  type PaymentStatusValue,
  ReviewVisibility,
  type ReviewVisibilityValue,
  UserStatus,
  type UserStatusValue,
} from '../../../core/api';
import type { UiBadgeVariant } from '../../../shared/ui';

// ============================ STORE ADMINS (/api/v1/super/store-admins) ============================

export interface StoreAdminSummaryDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly preferredLanguage: string;
  readonly status: UserStatusValue;
  readonly totpEnabled: boolean;
  readonly hasPendingInvite: boolean;
  readonly inviteExpiresAtUtc: string | null;
  readonly lastTwoFactorLoginAtUtc: string | null;
  readonly createdAtUtc: string;
  /** Optional raw token or link if exposed by a development/test provider. */
  readonly inviteToken?: string | null;
  readonly inviteUrl?: string | null;
}

export interface InviteStoreAdminRequest {
  readonly email: string;
  readonly fullName: string;
}

export interface UpdateStoreAdminRequest {
  readonly fullName: string;
  readonly preferredLanguage?: string | null;
}

export interface StaffActionReasonRequest {
  readonly reason?: string | null;
}

// ============================ CUSTOMERS & FLAGS (/api/v1/super/customers) ============================

export interface CustomerSummaryDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly preferredLanguage: string;
  readonly status: UserStatusValue;
  readonly isFlagged: boolean;
  readonly codBlocked: boolean;
  readonly openFlagsCount: number;
  readonly totalOrdersCount: number;
  readonly openOrdersCount: number;
  readonly createdAtUtc: string;
}

export interface CustomerFlagDto {
  readonly id: string;
  readonly userId: string;
  readonly reason: string;
  readonly orderId: string | null;
  readonly resolvedById: string | null;
  readonly resolvedAtUtc: string | null;
  readonly resolution: string | null;
  readonly createdAtUtc: string;
}

export interface CustomerAddressSummaryDto {
  readonly id: string;
  readonly governorateId: string;
  readonly governorateNameEn: string;
  readonly governorateNameAr: string;
  readonly city: string;
  readonly street: string;
  readonly building: string;
  readonly floor: string | null;
  readonly apartment: string | null;
  readonly landmark: string | null;
  readonly isDefault: boolean;
}

export interface CustomerOrderHistoryItemDto {
  readonly id: string;
  readonly orderNumber: string;
  readonly type: OrderTypeValue;
  readonly status: OrderStatusValue;
  readonly paymentStatus: PaymentStatusValue;
  readonly paymentMethod: PaymentMethodValue;
  readonly total: number;
  readonly amountPaid: number;
  readonly cancelReasonCode: CancelReasonCodeValue | null;
  readonly createdAtUtc: string;
}

export interface CustomerDetailDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly preferredLanguage: string;
  readonly status: UserStatusValue;
  readonly isFlagged: boolean;
  readonly codBlocked: boolean;
  readonly profileCompletedAtUtc: string | null;
  readonly createdAtUtc: string;
  readonly totalOrdersCount: number;
  readonly openOrdersCount: number;
  readonly openOrders: readonly CustomerOrderHistoryItemDto[];
  readonly orders: readonly CustomerOrderHistoryItemDto[];
  readonly flags: readonly CustomerFlagDto[];
  readonly addresses: readonly CustomerAddressSummaryDto[];
}

export interface CustomerSearchParams {
  readonly q?: string;
  readonly status?: UserStatusValue | null;
  readonly isFlagged?: boolean | null;
  readonly codBlocked?: boolean | null;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface FlagCustomerRequest {
  readonly reason: string;
  readonly orderId?: string | null;
}

export interface ResolveFlagRequest {
  readonly resolution: string;
}

export interface CodBlockRequest {
  readonly codBlocked: boolean;
  readonly reason: string;
}

export interface BanCustomerRequest {
  readonly reason: string;
  readonly blacklistEmail: boolean;
  readonly blacklistPhone: boolean;
  readonly blacklistGoogleSubject: boolean;
}

export interface UnbanCustomerRequest {
  readonly reason: string;
}

// ============================ BLACKLIST (/api/v1/super/blacklist) ============================

export interface BlacklistEntryDto {
  readonly id: string;
  readonly type: BlacklistTypeValue;
  readonly normalizedValue: string;
  readonly reason: string;
  readonly sourceUserId: string | null;
  readonly createdById: string;
  readonly createdAtUtc: string;
  readonly removedAtUtc: string | null;
}

export interface BlacklistSearchParams {
  readonly type?: BlacklistTypeValue | null;
  readonly includeRemoved?: boolean;
  readonly q?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface AddBlacklistEntryRequest {
  readonly type: BlacklistTypeValue;
  readonly value: string;
  readonly reason: string;
}

// ============================ REVIEWS MODERATION (/api/v1/super/reviews) ============================

export interface AdminReviewDto {
  readonly id: string;
  readonly artworkId: string;
  readonly artworkSlug: string;
  readonly artworkTitleEn: string;
  readonly artworkTitleAr: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly customerEmail: string;
  readonly orderItemId: string;
  readonly rating: number;
  readonly text: string;
  readonly visibility: ReviewVisibilityValue;
  readonly moderatedById: string | null;
  readonly moderationReason: string | null;
  readonly moderatedAtUtc: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface ReviewModerationSearchParams {
  readonly artworkId?: string;
  readonly customerId?: string;
  readonly visibility?: ReviewVisibilityValue | null;
  readonly rating?: number | null;
  readonly page?: number;
  readonly pageSize?: number;
}

// ============================ IMMUTABLE AUDIT LOG (/api/v1/super/audit-logs) ============================

export interface AuditLogDto {
  readonly id: string;
  readonly actorId: string | null;
  readonly actorRole: string;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string;
  readonly reason: string | null;
  readonly dataJson: string;
  readonly ip: string;
  readonly correlationId: string;
  readonly createdAtUtc: string;
}

export interface AuditLogSearchParams {
  readonly actorId?: string;
  readonly action?: string;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly fromUtc?: string;
  readonly toUtc?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

// ============================ OVERVIEW SUMMARY ============================

export interface SuperOverviewMetrics {
  readonly activeStoreAdmins: number;
  readonly pendingStoreAdminInvites: number;
  readonly flaggedCustomers: number;
  readonly codBlockedCustomers: number;
  readonly activeBlacklistEntries: number;
  readonly hiddenReviews: number;
}

export interface SuperMutationResult<T = void> {
  readonly ok: boolean;
  readonly data?: T;
  readonly errorMessage?: string;
}

// ============================ DISPLAY HELPERS ============================

export function staffStatusKey(staff: StoreAdminSummaryDto): string {
  if (staff.status === UserStatus.Deactivated) {
    return 'super.staff.status.deactivated';
  }
  if (staff.status === UserStatus.Banned) {
    return 'super.staff.status.banned';
  }
  if (staff.hasPendingInvite || !staff.totpEnabled) {
    return 'super.staff.status.invited';
  }
  return 'super.staff.status.active';
}

export function staffStatusVariant(staff: StoreAdminSummaryDto): UiBadgeVariant {
  if (staff.status === UserStatus.Deactivated || staff.status === UserStatus.Banned) {
    return 'danger';
  }
  if (staff.hasPendingInvite || !staff.totpEnabled) {
    return 'warning';
  }
  return 'success';
}

export function customerStatusKey(status: UserStatusValue): string {
  switch (status) {
    case UserStatus.Banned:
      return 'super.customers.status.banned';
    case UserStatus.Deactivated:
      return 'super.customers.status.deactivated';
    case UserStatus.Active:
    default:
      return 'super.customers.status.active';
  }
}

export function customerStatusVariant(status: UserStatusValue): UiBadgeVariant {
  switch (status) {
    case UserStatus.Banned:
      return 'danger';
    case UserStatus.Deactivated:
      return 'neutral';
    case UserStatus.Active:
    default:
      return 'success';
  }
}

export function blacklistTypeKey(type: BlacklistTypeValue): string {
  switch (type) {
    case BlacklistType.Phone:
      return 'super.blacklist.types.phone';
    case BlacklistType.GoogleSubject:
      return 'super.blacklist.types.googleSubject';
    case BlacklistType.Email:
    default:
      return 'super.blacklist.types.email';
  }
}

export function blacklistTypeVariant(type: BlacklistTypeValue): UiBadgeVariant {
  switch (type) {
    case BlacklistType.Phone:
      return 'warning';
    case BlacklistType.GoogleSubject:
      return 'info';
    case BlacklistType.Email:
    default:
      return 'neutral';
  }
}

export function reviewVisibilityKey(visibility: ReviewVisibilityValue): string {
  switch (visibility) {
    case ReviewVisibility.Hidden:
      return 'super.reviews.visibility.hidden';
    case ReviewVisibility.Deleted:
      return 'super.reviews.visibility.deleted';
    case ReviewVisibility.Visible:
    default:
      return 'super.reviews.visibility.visible';
  }
}

export function reviewVisibilityVariant(visibility: ReviewVisibilityValue): UiBadgeVariant {
  switch (visibility) {
    case ReviewVisibility.Hidden:
      return 'warning';
    case ReviewVisibility.Deleted:
      return 'danger';
    case ReviewVisibility.Visible:
    default:
      return 'success';
  }
}

export function auditActionVariant(action: string): UiBadgeVariant {
  const lowered = action.toLowerCase();
  if (
    lowered.includes('ban') ||
    lowered.includes('deactivat') ||
    lowered.includes('delete') ||
    lowered.includes('blacklistentryadded') ||
    lowered.includes('codblocked')
  ) {
    return 'danger';
  }
  if (
    lowered.includes('flag') ||
    lowered.includes('hidden') ||
    lowered.includes('reset') ||
    lowered.includes('removed')
  ) {
    return 'warning';
  }
  if (
    lowered.includes('activat') ||
    lowered.includes('restor') ||
    lowered.includes('unban') ||
    lowered.includes('resolved') ||
    lowered.includes('unblocked')
  ) {
    return 'success';
  }
  return 'info';
}

export function formatAuditJson(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) {
    return '{}';
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return raw;
  }
}
