/**
 * Exact SignalR event contracts verified against `Gallery.Api/Hubs/NotificationsHub.cs`
 * and `Gallery.Application/Abstractions/Notifications/NotificationPorts.cs` (SRS 10.4).
 *
 * Note: Unlike REST endpoints (numeric enums), SignalR event payloads explicitly
 * call `.ToString()` for `method`, `status`, and `paymentStatus`.
 */

export interface OrderCreatedEvent {
  readonly orderId: string;
  readonly number: string;
  readonly total: number;
  readonly method: string;
}

export interface CommissionSubmittedEvent {
  readonly requestId: string;
}

export interface OrderStatusChangedEvent {
  readonly orderId: string;
  readonly status: string;
  readonly paymentStatus: string;
}

export interface QuoteReceivedEvent {
  readonly requestId: string;
  readonly price: number;
  readonly days: number;
  readonly validUntil: string;
}

export interface PaymentConfirmedEvent {
  readonly orderId: string;
}

export interface PaymentAnomalyEvent {
  readonly orderId: string | null;
}

export interface RealtimeNotificationEvent {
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

export type RealtimeConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
