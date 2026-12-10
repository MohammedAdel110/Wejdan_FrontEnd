import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import type { CurrentUserDto } from '../../../core/auth';
import { SKIP_AUTH_REDIRECT, SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  GoogleSignInRequest,
  GoogleSignInResponse,
  StaffAcceptInviteRequest,
  StaffAcceptInviteResponse,
  StaffLoginRequest,
  StaffLoginResponse,
  StaffTwoFactorRequest,
} from './auth-api.models';

/**
 * Typed HTTP client for `/api/v1/auth/*` (`AuthController`).
 * Auth mutations suppress global redirect/toast interceptors so each screen can
 * present serene, neutral inline feedback (BR-04, BR-06, lockout countdowns).
 */
@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly api = inject(ApiClientService);

  private silentAuthContext(): HttpContext {
    return new HttpContext().set(SKIP_AUTH_REDIRECT, true).set(SKIP_ERROR_TOAST, true);
  }

  googleSignIn(request: GoogleSignInRequest): Observable<GoogleSignInResponse> {
    return this.api.post<GoogleSignInResponse, GoogleSignInRequest>('/auth/google', request, {
      context: this.silentAuthContext(),
    });
  }

  staffLogin(request: StaffLoginRequest): Observable<StaffLoginResponse> {
    return this.api.post<StaffLoginResponse, StaffLoginRequest>('/auth/staff/login', request, {
      context: this.silentAuthContext(),
    });
  }

  staffVerifyTwoFactor(request: StaffTwoFactorRequest): Observable<CurrentUserDto> {
    return this.api.post<CurrentUserDto, StaffTwoFactorRequest>('/auth/staff/2fa', request, {
      context: this.silentAuthContext(),
    });
  }

  staffAcceptInvite(request: StaffAcceptInviteRequest): Observable<StaffAcceptInviteResponse> {
    return this.api.post<StaffAcceptInviteResponse, StaffAcceptInviteRequest>(
      '/auth/staff/accept-invite',
      request,
      {
        context: this.silentAuthContext(),
      },
    );
  }

  logout(): Observable<void> {
    return this.api.post<void>('/auth/logout', undefined, {
      context: this.silentAuthContext(),
    });
  }

  logoutAll(): Observable<void> {
    return this.api.post<void>('/auth/logout-all', undefined, {
      context: this.silentAuthContext(),
    });
  }
}
