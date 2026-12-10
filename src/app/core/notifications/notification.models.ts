/**
 * Exact notification contracts verified against:
 * - `Gallery.Api/Controllers/NotificationsDashboardAndInvoicesControllers.cs`
 * - `Gallery.Application/Notifications/NotificationDtosAndLocalization.cs`
 * - `Gallery.Application/Notifications/OutboxEventHandlers.cs`
 */

export const NotificationTypes = {
  OrderCreated: 'order.created',
  OrderStatusChanged: 'order.statusChanged',
  PaymentConfirmed: 'payment.confirmed',
  PaymentAnomaly: 'payment.anomaly',
  CommissionSubmitted: 'commission.submitted',
  QuoteReceived: 'commission.quoteReceived',
  CustomerFlagged: 'customer.flagged',
  BannedCustomerOpenOrders: 'customer.bannedWithOpenOrders',
} as const;

export type NotificationTypeValue = (typeof NotificationTypes)[keyof typeof NotificationTypes];

export interface NotificationDto {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly body: string;
  readonly paramsJson: string;
  readonly link: string;
  readonly isRead: boolean;
  readonly readAtUtc: string | null;
  readonly createdAtUtc: string;
}

export interface NotificationsListDto {
  readonly items: readonly NotificationDto[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
  readonly totalPages: number;
  readonly unreadCount: number;
}

export interface MarkNotificationsReadRequest {
  readonly notificationId?: string | null;
  readonly markAll?: boolean | null;
}

export interface MarkNotificationsReadResultDto {
  readonly updatedCount: number;
  readonly unreadCount: number;
}

export type NotificationCategory = 'order' | 'payment' | 'commission' | 'governance' | 'general';

export interface FormattedNotification {
  readonly title: string;
  readonly body: string;
  readonly category: NotificationCategory;
  readonly resolvedLink: string | null;
}
