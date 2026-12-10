import {
  CancelReasonCode,
  type CancelReasonCodeValue,
  CustomRequestStatus,
  type CustomRequestStatusValue,
  OrderStatus,
  type OrderStatusValue,
  OrderType,
  type OrderTypeValue,
  type PaymentAnomalyStatusValue,
  PaymentMethod,
  type PaymentMethodValue,
  PaymentStatus,
  type PaymentStatusValue,
} from '../../../core/api';
import type { CustomQuoteDto } from '../../account/commissions/data/commissions.models';
import type { OrderDetailDto, OrderSummaryDto } from '../../account/orders/data/orders.models';

/**
 * Exact backend wire contracts verified against:
 * - `Gallery.Application/Dashboard/AdminDashboardQuery.cs` (`AdminDashboardDto`)
 * - `Gallery.Api/Controllers/AdminCommerceControllers.cs` (`AdminOrdersController`)
 * - `Gallery.Api/Controllers/CommissionsControllers.cs` (`AdminCommissionsController`)
 * - `Gallery.Api/Controllers/PaymentControllers.cs` (`AdminPaymentsController`)
 * - `Gallery.Application/Commissions/CommissionDtos.cs`
 * - `Gallery.Domain/Entities/Order.cs` & `CustomRequest.cs`
 */

export interface AdminDashboardDto {
  readonly newOrdersCount: number;
  readonly inProgressOrdersCount: number;
  readonly pendingQuotesCount: number;
  readonly revenueToday: number;
  readonly revenue7Days: number;
  readonly revenue30Days: number;
  readonly computedAtUtc: string;
}

export interface PaymentAnomalyDto {
  readonly id: string;
  readonly orderId: string | null;
  readonly orderNumber: string | null;
  readonly paymentTransactionId: string | null;
  readonly webhookEventId: string | null;
  readonly reasonCode: string;
  readonly amount: number;
  readonly currency: string;
  readonly gatewayTransactionId: string | null;
  readonly status: PaymentAnomalyStatusValue;
  readonly resolutionNote: string | null;
  readonly resolvedById: string | null;
  readonly resolvedAtUtc: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface ResolvePaymentAnomalyRequest {
  readonly resolutionNote: string;
}

export interface AdminOrderFilterParams {
  readonly status?: OrderStatusValue | null;
  readonly paymentStatus?: PaymentStatusValue | null;
  readonly paymentMethod?: PaymentMethodValue | null;
  readonly governorateId?: string | null;
  readonly fromUtc?: string | null;
  readonly toUtc?: string | null;
  readonly orderNumber?: string | null;
  readonly phone?: string | null;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface AdvanceOrderStatusRequest {
  readonly targetStatus: OrderStatusValue;
  readonly note?: string | null;
}

export interface CancelAdminOrderRequest {
  readonly reasonCode?: CancelReasonCodeValue | null;
  readonly reason?: string | null;
  readonly note?: string | null;
}

export interface RecordOrderRefundRequest {
  readonly amount: number;
  readonly gatewayRefundReference: string;
  readonly note?: string | null;
}

export interface AdminCustomRequestSummaryDto {
  readonly id: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly customerPhone: string;
  readonly mediumId: string;
  readonly mediumNameEn: string;
  readonly mediumNameAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly wantsFrame: boolean;
  readonly status: CustomRequestStatusValue;
  readonly orderId: string | null;
  readonly latestQuote: CustomQuoteDto | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface AdminCustomRequestDetailDto {
  readonly id: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly customerPhone: string;
  readonly mediumId: string;
  readonly mediumNameEn: string;
  readonly mediumNameAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly wantsFrame: boolean;
  readonly notes: string;
  readonly status: CustomRequestStatusValue;
  readonly declineReason: string | null;
  readonly orderId: string | null;
  readonly referenceImageUrl: string;
  readonly quotes: readonly CustomQuoteDto[];
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface DeclineCommissionRequest {
  readonly reason?: string | null;
}

export interface SendCommissionQuoteRequest {
  readonly totalPrice: number;
  readonly depositPercent: number;
  readonly durationDays: number;
  readonly message?: string | null;
  readonly validDays?: number | null;
}

export type AdminLiveEventKind =
  | 'orderCreated'
  | 'commissionSubmitted'
  | 'paymentConfirmed'
  | 'paymentAnomaly'
  | 'orderStatusChanged';

export interface AdminLiveEventItem {
  readonly id: string;
  readonly kind: AdminLiveEventKind;
  readonly timestampUtc: string;
  readonly orderId?: string | null;
  readonly orderNumber?: string | null;
  readonly requestId?: string | null;
  readonly amount?: number | null;
  readonly method?: string | null;
  readonly statusText?: string | null;
  readonly paymentStatusText?: string | null;
}

export interface NextOrderStatusStep {
  readonly targetStatus: OrderStatusValue;
  readonly actionLabelKey: string;
  readonly enabled: boolean;
  readonly disabledReasonKey: string | null;
  readonly reminderKey: string | null;
}

export const BUYER_ATTRIBUTABLE_COD_REASONS: readonly CancelReasonCodeValue[] = [
  CancelReasonCode.CustomerRequestAfterConfirmation,
  CancelReasonCode.RefusedOnDelivery,
  CancelReasonCode.Unreachable,
  CancelReasonCode.FakeOrder,
];

export const STORE_AND_ADMIN_CANCEL_REASONS: readonly CancelReasonCodeValue[] = [
  CancelReasonCode.AdminCancelled,
  CancelReasonCode.StoreFault,
  CancelReasonCode.CustomerRequestBeforeConfirmation,
];

export function isBuyerAttributableCodReason(code: CancelReasonCodeValue | null): boolean {
  return code !== null && BUYER_ATTRIBUTABLE_COD_REASONS.includes(code);
}

/**
 * SRS Section 4.1 strict order state machine guards for Store Admin UI.
 * Steps can never be skipped; Delivered and Cancelled are final.
 */
export function getNextOrderStatusStep(
  order: Pick<OrderDetailDto, 'type' | 'status' | 'paymentStatus' | 'paymentMethod' | 'balanceDue'>,
): NextOrderStatusStep | null {
  switch (order.status) {
    case OrderStatus.Pending: {
      const isUnpaidOnline =
        order.paymentMethod === PaymentMethod.Online && order.paymentStatus !== PaymentStatus.Paid;
      return {
        targetStatus: OrderStatus.Confirmed,
        actionLabelKey: 'admin.orders.detail.advanceTo.confirmed',
        enabled: !isUnpaidOnline,
        disabledReasonKey: isUnpaidOnline ? 'admin.orders.detail.unpaidOnlineConfirmNote' : null,
        reminderKey: null,
      };
    }
    case OrderStatus.Confirmed:
      return {
        targetStatus: OrderStatus.InProgress,
        actionLabelKey: 'admin.orders.detail.advanceTo.inProgress',
        enabled: true,
        disabledReasonKey: null,
        reminderKey: null,
      };
    case OrderStatus.InProgress:
      return {
        targetStatus: OrderStatus.Ready,
        actionLabelKey: 'admin.orders.detail.advanceTo.ready',
        enabled: true,
        disabledReasonKey: null,
        reminderKey: null,
      };
    case OrderStatus.Ready: {
      const blockedByCommissionBalance =
        order.type === OrderType.Commission &&
        (order.balanceDue > 0 || order.paymentStatus !== PaymentStatus.Paid);
      return {
        targetStatus: OrderStatus.Shipped,
        actionLabelKey: 'admin.orders.detail.advanceTo.shipped',
        enabled: !blockedByCommissionBalance,
        disabledReasonKey: blockedByCommissionBalance
          ? 'admin.orders.detail.commissionBalanceRequired'
          : null,
        reminderKey: null,
      };
    }
    case OrderStatus.Shipped:
      return {
        targetStatus: OrderStatus.Delivered,
        actionLabelKey: 'admin.orders.detail.advanceTo.delivered',
        enabled: true,
        disabledReasonKey: null,
        reminderKey:
          order.paymentMethod === PaymentMethod.Cod
            ? 'admin.orders.detail.codDeliverReminder'
            : null,
      };
    case OrderStatus.Delivered:
    case OrderStatus.Cancelled:
    default:
      return null;
  }
}

export function canAdminCancelOrder(status: OrderStatusValue): boolean {
  return status !== OrderStatus.Delivered && status !== OrderStatus.Cancelled;
}

/**
 * SRS Section 4.1 (`Order.Cancel`): Admin MUST provide a written note/reason when cancelling
 * an order in `InProgress`, `Ready`, or `Shipped` status.
 */
export function isAdminCancelReasonRequired(status: OrderStatusValue): boolean {
  return (
    status === OrderStatus.InProgress ||
    status === OrderStatus.Ready ||
    status === OrderStatus.Shipped
  );
}

/**
 * SRS Section 4.2 (`Order.RecordManualRefund`): Manual gateway refund recording is permitted
 * when `PaymentStatus === RefundPending`.
 */
export function canAdminRecordRefund(order: Pick<OrderDetailDto, 'paymentStatus'>): boolean {
  return order.paymentStatus === PaymentStatus.RefundPending;
}

/**
 * `CustomRequest.AddQuote` strictly allows sending or revising a quote while `Submitted` or `Quoted`.
 */
export function canAdminQuoteCommission(status: CustomRequestStatusValue): boolean {
  return status === CustomRequestStatus.Submitted || status === CustomRequestStatus.Quoted;
}

/**
 * `CustomRequest.Decline` strictly allows declining a commission request while `Submitted`.
 */
export function canAdminDeclineCommission(status: CustomRequestStatusValue): boolean {
  return status === CustomRequestStatus.Submitted;
}

/**
 * Exact midpoint-away-from-zero rounding to 2 decimal places matching backend `Money.Round`
 * (`Math.Round(amount, 2, MidpointRounding.AwayFromZero)`).
 */
export function roundMoneyAwayFromZero(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const sign = value < 0 ? -1 : 1;
  const scaled = Math.abs(value) * 100;
  const rounded = Math.floor(scaled + 0.5 + 1e-12) / 100;
  return sign * rounded;
}

export interface QuoteBreakdownPreview {
  readonly totalPrice: number;
  readonly depositPercent: number;
  readonly depositAmount: number;
  readonly remainingPaintingBalance: number;
}

export function computeQuoteBreakdown(
  totalPrice: number,
  depositPercent: number,
): QuoteBreakdownPreview {
  const safePrice =
    Number.isFinite(totalPrice) && totalPrice > 0 ? roundMoneyAwayFromZero(totalPrice) : 0;
  const safePercent = Number.isFinite(depositPercent)
    ? Math.min(100, Math.max(0, Math.round(depositPercent)))
    : 0;
  const depositAmount = roundMoneyAwayFromZero((safePrice * safePercent) / 100);
  const remainingPaintingBalance = Math.max(0, roundMoneyAwayFromZero(safePrice - depositAmount));
  return {
    totalPrice: safePrice,
    depositPercent: safePercent,
    depositAmount,
    remainingPaintingBalance,
  };
}

/**
 * Routes a single search box value to either `phone` or `orderNumber` query parameter
 * matching `AdminOrdersController.List` (`orderNumber` & `phone`).
 */
export function splitOrderSearchQuery(raw: string): {
  readonly orderNumber: string | null;
  readonly phone: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { orderNumber: null, phone: null };
  }

  // Normalize Arabic-Indic digits to Western for detection
  const normalized = trimmed
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

  const looksLikePhone =
    /^(?:\+?20|01|\+)[0-9\s-]{4,}$/.test(normalized) ||
    (/^[0-9\s+]+$/.test(normalized) && normalized.replace(/\D/g, '').length >= 8);

  if (looksLikePhone) {
    return { orderNumber: null, phone: trimmed };
  }

  return { orderNumber: trimmed, phone: null };
}

export type { OrderDetailDto, OrderSummaryDto, OrderTypeValue };
