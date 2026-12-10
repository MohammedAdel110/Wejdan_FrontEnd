import { isPlatformBrowser } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { RoleNames, UserRole } from '../api/api-enums';
import { SKIP_AUTH_REDIRECT, SKIP_ERROR_TOAST } from '../interceptors/http-context.tokens';
import { AuthStatus, CurrentUserDto } from './auth.models';

/**
 * Signal-based session state store (SRS 7.4 / 12.1).
 * Authoritative session resides in HttpOnly `gallery.sid` cookie on the server;
 * this store mirrors `GET /api/v1/auth/me` for UI state and client-side routing usability.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly api = inject(ApiClientService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _user = signal<CurrentUserDto | null>(null);
  private readonly _status = signal<AuthStatus>('unknown');
  private readonly _csrfReady = signal(false);

  private inFlightProbe: Promise<CurrentUserDto | null> | null = null;

  readonly user = this._user.asReadonly();
  readonly status = this._status.asReadonly();
  readonly csrfReady = this._csrfReady.asReadonly();

  readonly isAuthenticated = computed(
    () => this._status() === 'authenticated' && this._user() !== null,
  );
  readonly isAnonymous = computed(() => this._status() === 'anonymous');
  readonly role = computed<UserRole | null>(() => this._user()?.role ?? null);
  readonly isCustomer = computed(() => this.role() === RoleNames.Customer);
  readonly isStoreAdmin = computed(() => this.role() === RoleNames.StoreAdmin);
  readonly isSuperAdmin = computed(() => this.role() === RoleNames.SuperAdmin);
  readonly isProfileComplete = computed(() => this._user()?.profileCompleted ?? false);
  readonly needsOnboarding = computed(() => this.isCustomer() && !this.isProfileComplete());

  /**
   * Browser-only non-blocking session probe calling `GET /api/v1/auth/me`.
   * Treats `401` cleanly as `anonymous` without toast or redirect.
   * Deduplicates concurrent calls via single-flight promise.
   */
  initialize(): Promise<CurrentUserDto | null> {
    return this.loadMe(false);
  }

  /**
   * Ensures initial session resolution has completed before evaluating guards.
   */
  ensureInitialized(): Promise<CurrentUserDto | null> {
    if (this._status() !== 'unknown') {
      return Promise.resolve(this._user());
    }
    return this.loadMe(false);
  }

  loadMe(force = true): Promise<CurrentUserDto | null> {
    if (!this.isBrowser) {
      this._user.set(null);
      this._status.set('anonymous');
      return Promise.resolve(null);
    }

    if (!force && this._status() !== 'unknown') {
      return Promise.resolve(this._user());
    }

    if (this.inFlightProbe) {
      return this.inFlightProbe;
    }

    const context = new HttpContext().set(SKIP_AUTH_REDIRECT, true).set(SKIP_ERROR_TOAST, true);

    const request = firstValueFrom(this.api.get<CurrentUserDto>('/auth/me', { context }))
      .then((user) => {
        this._user.set(user);
        this._status.set('authenticated');
        return user;
      })
      .catch(() => {
        this._user.set(null);
        this._status.set('anonymous');
        return null;
      })
      .finally(() => {
        this.inFlightProbe = null;
      });

    this.inFlightProbe = request;
    return request;
  }

  setAuthenticatedUser(user: CurrentUserDto): void {
    this._user.set(user);
    this._status.set('authenticated');
  }

  clearSession(): void {
    this._user.set(null);
    this._status.set('anonymous');
  }

  markCsrfReady(ready = true): void {
    this._csrfReady.set(ready);
  }
}
