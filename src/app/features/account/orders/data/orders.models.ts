import {
  CancelReasonCode,
  type CancelReasonCodeValue,
  OrderStatus,
  type OrderStatusValue,
  OrderType,
  type OrderTypeValue,
  PaymentMethod,
  PaymentPurpose,
  type PaymentPurposeValue,
  PaymentStatus,
  type PaymentStatusValue,
  PaymentTransactionStatus,
  type PaymentTransactionStatusValue,
  type ReviewVisibilityValue,
} from '../../../../core/api';
import type { UiBadgeVariant } from '../../../../shared/ui';

export {
  PENDING_PAYMENT_ORDER_STORAGE_KEY,
  type OrderDetailDto,
  type OrderItemDto,
  type OrderStatusHistoryDto,
  type OrderSummaryDto,
  type PaymentInitiationDto,
  type PaymentTransactionSummaryDto,
} from '../../../checkout/data/checkout.models';

/**
 * Exact backend contracts verified against:
 * - `Gallery.Api/Controllers/CustomerCartAndCheckoutControllers.cs` (`CustomerOrdersController`)
 * - `Gallery.Api/Controllers/ReviewsAndModerationControllers.cs` (`CustomerReviewsController`)
 * - `Gallery.Application/Reviews/ReviewsCommandsAndQueries.cs`
 */

export type OrderFilterTab = 'all' | 'active' | 'completed' | 'cancelled';

export interface CancelMyOrderRequest {
  readonly note?: string | null;
}

export interface SubmitReviewRequest {
  readonly artworkId: string;
  readonly rating: number;
  readonly text?: string | null;
  readonly orderId?: string | null;
}

export interface EditReviewRequest {
  readonly rating: number;
  readonly text?: string | null;
}

export interface CustomerReviewDto {
  readonly id: string;
  readonly artworkId: string;
  readonly orderItemId: string;
  readonly rating: number;
  readonly text: string;
  readonly visibility: ReviewVisibilityValue;
  readonly artworkRatingAverage: number;
  readonly artworkRatingCount: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface CustomerReviewListItemDto {
  readonly id: string;
  readonly artworkId: string;
  readonly artworkSlug: string;
  readonly artworkTitleEn: string;
  readonly artworkTitleAr: string;
  readonly orderItemId: string;
  readonly rating: number;
  readonly text: string;
  readonly visibility: ReviewVisibilityValue;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export const ORDER_TIMELINE_STEPS: readonly OrderStatusValue[] = [
  OrderStatus.Pending,
  OrderStatus.Confirmed,
  OrderStatus.InProgress,
  OrderStatus.Ready,
  OrderStatus.Shipped,
  OrderStatus.Delivered,
];

export function orderStatusKey(status: OrderStatusValue): string {
  switch (status) {
    case OrderStatus.Pending:
      return 'orders.status.pending';
    case OrderStatus.Confirmed:
      return 'orders.status.confirmed';
    case OrderStatus.InProgress:
      return 'orders.status.inProgress';
    case OrderStatus.Ready:
      return 'orders.status.ready';
    case OrderStatus.Shipped:
      return 'orders.status.shipped';
    case OrderStatus.Delivered:
      return 'orders.status.delivered';
    case OrderStatus.Cancelled:
      return 'orders.status.cancelled';
    default:
      return 'orders.status.pending';
  }
}

export function orderStatusVariant(status: OrderStatusValue): UiBadgeVariant {
  switch (status) {
    case OrderStatus.Delivered:
      return 'success';
    case OrderStatus.Cancelled:
      return 'danger';
    case OrderStatus.Pending:
      return 'warning';
    case OrderStatus.Confirmed:
    case OrderStatus.InProgress:
    case OrderStatus.Ready:
    case OrderStatus.Shipped:
      return 'info';
    default:
      return 'neutral';
  }
}

export function paymentStatusKey(status: PaymentStatusValue): string {
  switch (status) {
    case PaymentStatus.Unpaid:
      return 'orders.paymentStatus.unpaid';
    case PaymentStatus.AwaitingPayment:
      return 'orders.paymentStatus.awaitingPayment';
    case PaymentStatus.PartiallyPaid:
      return 'orders.paymentStatus.partiallyPaid';
    case PaymentStatus.Paid:
      return 'orders.paymentStatus.paid';
    case PaymentStatus.Expired:
      return 'orders.paymentStatus.expired';
    case PaymentStatus.RefundPending:
      return 'orders.paymentStatus.refundPending';
    case PaymentStatus.Refunded:
      return 'orders.paymentStatus.refunded';
    default:
      return 'orders.paymentStatus.unpaid';
  }
}

export function paymentStatusVariant(status: PaymentStatusValue): UiBadgeVariant {
  switch (status) {
    case PaymentStatus.Paid:
      return 'success';
    case PaymentStatus.PartiallyPaid:
    case PaymentStatus.AwaitingPayment:
    case PaymentStatus.RefundPending:
      return 'warning';
    case PaymentStatus.Expired:
      return 'danger';
    case PaymentStatus.Refunded:
      return 'info';
    default:
      return 'neutral';
  }
}

export function orderTypeKey(type: OrderTypeValue): string {
  return type === OrderType.Commission ? 'orders.type.commission' : 'orders.type.standard';
}

export function paymentPurposeKey(purpose: PaymentPurposeValue): string {
  switch (purpose) {
    case PaymentPurpose.Deposit:
      return 'orders.paymentPurpose.deposit';
    case PaymentPurpose.Balance:
      return 'orders.paymentPurpose.balance';
    case PaymentPurpose.Refund:
      return 'orders.paymentPurpose.refund';
    default:
      return 'orders.paymentPurpose.full';
  }
}

export function paymentTxStatusKey(status: PaymentTransactionStatusValue): string {
  switch (status) {
    case PaymentTransactionStatus.Succeeded:
      return 'orders.txStatus.succeeded';
    case PaymentTransactionStatus.Failed:
      return 'orders.txStatus.failed';
    case PaymentTransactionStatus.Expired:
      return 'orders.txStatus.expired';
    default:
      return 'orders.txStatus.pending';
  }
}

export function paymentTxStatusVariant(status: PaymentTransactionStatusValue): UiBadgeVariant {
  switch (status) {
    case PaymentTransactionStatus.Succeeded:
      return 'success';
    case PaymentTransactionStatus.Failed:
    case PaymentTransactionStatus.Expired:
      return 'danger';
    default:
      return 'warning';
  }
}

export function cancelReasonKey(code: CancelReasonCodeValue | null): string | null {
  if (code === null || code === undefined) {
    return null;
  }
  switch (code) {
    case CancelReasonCode.CustomerRequestBeforeConfirmation:
      return 'orders.cancelReasons.customerBeforeConfirmation';
    case CancelReasonCode.CustomerRequestAfterConfirmation:
      return 'orders.cancelReasons.customerAfterConfirmation';
    case CancelReasonCode.RefusedOnDelivery:
      return 'orders.cancelReasons.refusedOnDelivery';
    case CancelReasonCode.Unreachable:
      return 'orders.cancelReasons.unreachable';
    case CancelReasonCode.FakeOrder:
      return 'orders.cancelReasons.fakeOrder';
    case CancelReasonCode.StoreFault:
      return 'orders.cancelReasons.storeFault';
    case CancelReasonCode.PaymentExpired:
      return 'orders.cancelReasons.paymentExpired';
    case CancelReasonCode.AdminCancelled:
      return 'orders.cancelReasons.adminCancelled';
    default:
      return null;
  }
}

/**
 * SRS Section 4.1: Customers may cancel orders ONLY while `Pending` or `Confirmed`.
 */
export function canCustomerCancelOrder(status: OrderStatusValue): boolean {
  return status === OrderStatus.Pending || status === OrderStatus.Confirmed;
}

/**
 * FR-CHK-05: Online order awaiting initial payment with an unexpired reservation window.
 */
export function canRetryOrderPayment(
  order: {
    readonly paymentMethod: number;
    readonly status: OrderStatusValue;
    readonly paymentStatus: PaymentStatusValue;
    readonly reservationExpiresAtUtc: string | null;
  },
  nowMs = Date.now(),
): boolean {
  if (
    order.paymentMethod !== PaymentMethod.Online ||
    order.status !== OrderStatus.Pending ||
    order.paymentStatus !== PaymentStatus.AwaitingPayment ||
    !order.reservationExpiresAtUtc
  ) {
    return false;
  }

  const expiryMs = Date.parse(order.reservationExpiresAtUtc);
  return Number.isFinite(expiryMs) && expiryMs > nowMs;
}

/**
 * FR-COM-08 & Section 4.3: Commission order in `Ready` status with remaining balance due.
 */
export function canPayCommissionBalance(order: {
  readonly type: OrderTypeValue;
  readonly paymentMethod: number;
  readonly status: OrderStatusValue;
  readonly paymentStatus: PaymentStatusValue;
  readonly balanceDue: number;
}): boolean {
  return (
    order.type === OrderType.Commission &&
    order.paymentMethod === PaymentMethod.Online &&
    order.status === OrderStatus.Ready &&
    order.paymentStatus === PaymentStatus.PartiallyPaid &&
    order.balanceDue > 0
  );
}

/**
 * FR-REV-01 & BR-43: Verified reviews are strictly available for `Delivered` `Standard` orders.
 */
export function canReviewOrder(order: {
  readonly type: OrderTypeValue;
  readonly status: OrderStatusValue;
}): boolean {
  return order.type === OrderType.Standard && order.status === OrderStatus.Delivered;
}
