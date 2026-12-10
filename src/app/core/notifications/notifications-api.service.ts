import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../api';
import { SKIP_ERROR_TOAST } from '../interceptors';
import type {
  MarkNotificationsReadRequest,
  MarkNotificationsReadResultDto,
  NotificationsListDto,
} from './notification.models';

/**
 * Typed HTTP client for `/api/v1/me/notifications` (`NotificationsController`).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsApiService {
  private readonly api = inject(ApiClientService);

  list(page = 1, pageSize = 25): Observable<NotificationsListDto> {
    return this.api.get<NotificationsListDto>('/me/notifications', {
      params: { page, pageSize },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  markRead(notificationId: string): Observable<MarkNotificationsReadResultDto> {
    return this.api.post<MarkNotificationsReadResultDto, MarkNotificationsReadRequest>(
      '/me/notifications/read',
      {
        notificationId,
        markAll: false,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  markAllRead(): Observable<MarkNotificationsReadResultDto> {
    return this.api.post<MarkNotificationsReadResultDto, MarkNotificationsReadRequest>(
      '/me/notifications/read',
      {
        notificationId: null,
        markAll: true,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
