/**
 * Verified backend protocol constants (Gallery.Api Program.cs & AuthController.cs).
 * Consumed by Phase F2 interceptors and SignalR RealtimeService.
 */
export const GALLERY_API_CONTRACT = {
  apiPrefix: '/api/v1',
  csrfEndpoint: '/api/v1/auth/csrf',
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  correlationIdHeader: 'X-Correlation-Id',
  notificationsHubPath: '/hubs/notifications',
} as const;
