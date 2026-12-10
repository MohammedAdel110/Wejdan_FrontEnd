import type {
  CancelReasonCodeValue,
  OrderStatusValue,
  OrderTypeValue,
  PaymentGatewayValue,
  PaymentMethodValue,
  PaymentPurposeValue,
  PaymentStatusValue,
  PaymentTransactionStatusValue,
} from '../../../core/api';

/**
 * Exact backend commerce contracts verified against:
 * - `Gallery.Api/Controllers/CustomerCartAndCheckoutControllers.cs`
 * - `Gallery.Application/Orders/OrderDtos.cs`
 * - `Gallery.Application/Payments/PaymentDtos.cs`
 * - `Gallery.Domain/Policies/CodEligibilityPolicy.cs`
 * - `Gallery.Domain/Policies/PromoValidationPolicy.cs`
 */

export const PENDING_PAYMENT_ORDER_STORAGE_KEY = 'wejdan.pending_payment_order_id';

export const CodReasonCode = {
  GloballyDisabled: 'COD_GLOBALLY_DISABLED',
  GovernorateDisabled: 'COD_GOVERNORATE_DISABLED',
  CommissionNotAllowed: 'COD_NOT_ALLOWED_FOR_COMMISSION',
  CustomerFlagged: 'COD_CUSTOMER_FLAGGED',
  CustomerBlocked: 'COD_CUSTOMER_BLOCKED',
  CeilingExceeded: 'COD_CEILING_EXCEEDED',
} as const;

export interface CheckoutQuoteRequest {
  readonly addressId?: string | null;
  readonly governorateId?: string | null;
  readonly promoCode?: string | null;
}

export interface CheckoutQuoteLineDto {
  readonly artworkId: string;
  readonly titleEn: string;
  readonly titleAr: string;
  readonly variantId: string | null;
  readonly variantLabelEn: string | null;
  readonly variantLabelAr: string | null;
  readonly isFramed: boolean;
  readonly baseOrVariantPrice: number;
  readonly framingSurcharge: number;
  readonly unitPrice: number;
  readonly quantity: number;
  readonly lineSubtotal: number;
  readonly isPromoEligible: boolean;
  readonly lineDiscount: number;
  readonly lineTotal: number;
}

export interface CheckoutPromoResultDto {
  readonly applied: boolean;
  readonly code: string | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly eligibleSubtotal: number;
  readonly discountAmount: number;
}

export interface CodEligibilityDto {
  readonly isEligible: boolean;
  readonly reasonCodes: readonly string[];
  readonly primaryReasonCode: string | null;
}

export interface CheckoutQuoteDto {
  readonly governorateId: string;
  readonly governorateNameEn: string;
  readonly governorateNameAr: string;
  readonly estimatedDays: number;
  readonly lines: readonly CheckoutQuoteLineDto[];
  readonly subtotal: number;
  readonly discountAmount: number;
  readonly shippingFee: number;
  readonly total: number;
  readonly promo: CheckoutPromoResultDto | null;
  readonly codEligibility: CodEligibilityDto;
  readonly isOnlineEligible: boolean;
}

export interface PlaceOrderRequest {
  readonly addressId: string;
  readonly paymentMethod: PaymentMethodValue;
  readonly promoCode: string | null;
  readonly expectedTotal: number;
}

export interface OrderItemDto {
  readonly id: string;
  readonly artworkId: string | null;
  readonly variantId: string | null;
  readonly titleEn: string;
  readonly titleAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly mediumEn: string;
  readonly mediumAr: string;
  readonly isFramed: boolean;
  readonly unitPrice: number;
  readonly framingSurcharge: number;
  readonly quantity: number;
  readonly lineDiscount: number;
  readonly lineTotal: number;
  readonly imageUrl: string | null;
}

export interface OrderStatusHistoryDto {
  readonly id: string;
  readonly fromStatus: OrderStatusValue | null;
  readonly toStatus: OrderStatusValue;
  readonly actorId: string | null;
  readonly note: string;
  readonly createdAtUtc: string;
}

export interface PaymentTransactionSummaryDto {
  readonly id: string;
  readonly orderId: string;
  readonly purpose: PaymentPurposeValue;
  readonly gateway: PaymentGatewayValue;
  readonly merchantReference: string;
  readonly gatewayOrderId: string;
  readonly gatewayTransactionId: string | null;
  readonly amount: number;
  readonly currency: string;
  readonly status: PaymentTransactionStatusValue;
  readonly methodType: string | null;
  readonly failureCode: string | null;
  readonly expiresAtUtc: string;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface OrderSummaryDto {
  readonly id: string;
  readonly orderNumber: string;
  readonly customerId: string;
  readonly type: OrderTypeValue;
  readonly status: OrderStatusValue;
  readonly paymentStatus: PaymentStatusValue;
  readonly paymentMethod: PaymentMethodValue;
  readonly subtotal: number;
  readonly discountAmount: number;
  readonly promoCodeText: string | null;
  readonly shippingFee: number;
  readonly total: number;
  readonly amountPaid: number;
  readonly balanceDue: number;
  readonly customerName: string;
  readonly phone: string;
  readonly governorateId: string;
  readonly governorateNameEn: string;
  readonly governorateNameAr: string;
  readonly itemCount: number;
  readonly reservationExpiresAtUtc: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface OrderDetailDto {
  readonly id: string;
  readonly orderNumber: string;
  readonly customerId: string;
  readonly type: OrderTypeValue;
  readonly status: OrderStatusValue;
  readonly paymentStatus: PaymentStatusValue;
  readonly paymentMethod: PaymentMethodValue;
  readonly subtotal: number;
  readonly discountAmount: number;
  readonly promoCodeText: string | null;
  readonly shippingFee: number;
  readonly total: number;
  readonly depositAmount: number | null;
  readonly amountPaid: number;
  readonly balanceDue: number;
  readonly customerName: string;
  readonly phone: string;
  readonly governorateId: string;
  readonly governorateNameEn: string;
  readonly governorateNameAr: string;
  readonly addressText: string;
  readonly language: string;
  readonly reservationExpiresAtUtc: string | null;
  readonly cancelReasonCode: CancelReasonCodeValue | null;
  readonly cancelledById: string | null;
  readonly items: readonly OrderItemDto[];
  readonly statusHistory: readonly OrderStatusHistoryDto[];
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly checkoutUrl: string | null;
  readonly paymentTransactionId: string | null;
  readonly paymentExpiresAtUtc: string | null;
  readonly payments: readonly PaymentTransactionSummaryDto[] | null;
}

export interface PaymentInitiationDto {
  readonly paymentTransactionId: string;
  readonly orderId: string;
  readonly merchantReference: string;
  readonly amount: number;
  readonly currency: string;
  readonly checkoutUrl: string;
  readonly expiresAtUtc: string;
}

export interface PriceChangedConflictState {
  readonly previousTotal: number;
  readonly currentTotal: number;
  readonly updatedQuote: CheckoutQuoteDto | null;
}
