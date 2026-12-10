/**
 * Exact backend wire enum values verified from `Gallery.Domain/Enums/*.cs` and `Program.cs`.
 * `Gallery.Api` uses System.Text.Json default numeric enum serialization (no JsonStringEnumConverter).
 * Note: SignalR event payloads explicitly serialize enum names as strings via `.ToString()`.
 */

export const RoleNames = {
  Customer: 'Customer',
  StoreAdmin: 'StoreAdmin',
  SuperAdmin: 'SuperAdmin',
} as const;

export type UserRole = (typeof RoleNames)[keyof typeof RoleNames];

export const UserStatus = {
  Active: 0,
  Banned: 1,
  Deactivated: 2,
} as const;
export type UserStatusValue = (typeof UserStatus)[keyof typeof UserStatus];

export const BlacklistType = {
  Email: 0,
  Phone: 1,
  GoogleSubject: 2,
} as const;
export type BlacklistTypeValue = (typeof BlacklistType)[keyof typeof BlacklistType];

export const EditionType = {
  Original: 0,
  MultiCopy: 1,
} as const;
export type EditionTypeValue = (typeof EditionType)[keyof typeof EditionType];

export const FramingMode = {
  Unframed: 0,
  Framed: 1,
  Both: 2,
} as const;
export type FramingModeValue = (typeof FramingMode)[keyof typeof FramingMode];

export const PublicationStatus = {
  Draft: 0,
  Published: 1,
  Archived: 2,
} as const;
export type PublicationStatusValue = (typeof PublicationStatus)[keyof typeof PublicationStatus];

export const ArtworkAvailability = {
  Available: 0,
  Reserved: 1,
  Sold: 2,
} as const;
export type ArtworkAvailabilityValue =
  (typeof ArtworkAvailability)[keyof typeof ArtworkAvailability];

export const MediaProcessingStatus = {
  Pending: 0,
  Processing: 1,
  Ready: 2,
  Failed: 3,
} as const;
export type MediaProcessingStatusValue =
  (typeof MediaProcessingStatus)[keyof typeof MediaProcessingStatus];

export const PromoScope = {
  Global: 0,
  Categories: 1,
  Artwork: 2,
} as const;
export type PromoScopeValue = (typeof PromoScope)[keyof typeof PromoScope];

export const PromoDiscountType = {
  Percentage: 0,
  Fixed: 1,
} as const;
export type PromoDiscountTypeValue = (typeof PromoDiscountType)[keyof typeof PromoDiscountType];

export const OrderType = {
  Standard: 0,
  Commission: 1,
} as const;
export type OrderTypeValue = (typeof OrderType)[keyof typeof OrderType];

export const OrderStatus = {
  Pending: 0,
  Confirmed: 1,
  InProgress: 2,
  Ready: 3,
  Shipped: 4,
  Delivered: 5,
  Cancelled: 6,
} as const;
export type OrderStatusValue = (typeof OrderStatus)[keyof typeof OrderStatus];

export const PaymentStatus = {
  Unpaid: 0,
  AwaitingPayment: 1,
  PartiallyPaid: 2,
  Paid: 3,
  Expired: 4,
  RefundPending: 5,
  Refunded: 6,
} as const;
export type PaymentStatusValue = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentMethod = {
  Online: 0,
  Cod: 1,
} as const;
export type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const CancelReasonCode = {
  CustomerRequestBeforeConfirmation: 0,
  CustomerRequestAfterConfirmation: 1,
  RefusedOnDelivery: 2,
  Unreachable: 3,
  FakeOrder: 4,
  StoreFault: 5,
  PaymentExpired: 6,
  AdminCancelled: 7,
} as const;
export type CancelReasonCodeValue = (typeof CancelReasonCode)[keyof typeof CancelReasonCode];

export const CustomRequestStatus = {
  Submitted: 0,
  Declined: 1,
  Quoted: 2,
  QuoteRejected: 3,
  QuoteExpired: 4,
  AwaitingDeposit: 5,
  Converted: 6,
  Withdrawn: 7,
} as const;
export type CustomRequestStatusValue =
  (typeof CustomRequestStatus)[keyof typeof CustomRequestStatus];

export const CustomQuoteStatus = {
  Active: 0,
  Superseded: 1,
  Approved: 2,
  Rejected: 3,
  Expired: 4,
} as const;
export type CustomQuoteStatusValue = (typeof CustomQuoteStatus)[keyof typeof CustomQuoteStatus];

export const PaymentPurpose = {
  Full: 0,
  Deposit: 1,
  Balance: 2,
  Refund: 3,
} as const;
export type PaymentPurposeValue = (typeof PaymentPurpose)[keyof typeof PaymentPurpose];

export const PaymentGateway = {
  Paymob: 0,
} as const;
export type PaymentGatewayValue = (typeof PaymentGateway)[keyof typeof PaymentGateway];

export const PaymentTransactionStatus = {
  Pending: 0,
  Succeeded: 1,
  Failed: 2,
  Expired: 3,
} as const;
export type PaymentTransactionStatusValue =
  (typeof PaymentTransactionStatus)[keyof typeof PaymentTransactionStatus];

export const PaymentAnomalyStatus = {
  Open: 0,
  Resolved: 1,
} as const;
export type PaymentAnomalyStatusValue =
  (typeof PaymentAnomalyStatus)[keyof typeof PaymentAnomalyStatus];

export const ReviewVisibility = {
  Visible: 0,
  Hidden: 1,
  Deleted: 2,
} as const;
export type ReviewVisibilityValue = (typeof ReviewVisibility)[keyof typeof ReviewVisibility];
