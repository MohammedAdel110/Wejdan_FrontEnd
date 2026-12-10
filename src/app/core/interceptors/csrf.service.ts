import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { Observable, finalize, map, of, shareReplay, tap } from 'rxjs';
import { AuthStore } from '../auth/auth.store';
import { GALLERY_API_CONTRACT } from './backend-contract';
import { SKIP_AUTH_REDIRECT, SKIP_CSRF, SKIP_ERROR_TOAST } from './http-context.tokens';

interface CsrfTokenResponse {
  readonly token?: string;
}

/**
 * Manages the double-submit XSRF token (`XSRF-TOKEN` cookie -> `X-XSRF-TOKEN` header)
 * with single-flight deduplication so parallel unsafe calls never stampede `/api/v1/auth/csrf`.
 */
@Injectable({ providedIn: 'root' })
export class CsrfService {
  private readonly document = inject(DOCUMENT);
  private readonly http = inject(HttpClient);
  private readonly authStore = inject(AuthStore);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private inFlight$: Observable<string | null> | null = null;
  private fallbackToken: string | null = null;

  /**
   * Reads the readable `XSRF-TOKEN` cookie set by `GET /api/v1/auth/csrf`.
   */
  readCookieToken(): string | null {
    if (!this.isBrowser) {
      return null;
    }

    const rawCookie = this.document.cookie;
    if (!rawCookie) {
      return null;
    }

    const targetName = `${GALLERY_API_CONTRACT.xsrfCookieName}=`;
    const parts = rawCookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(targetName)) {
        const value = trimmed.slice(targetName.length);
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      }
    }

    return null;
  }

  /**
   * Returns the current XSRF token from the cookie if present, otherwise fetches
   * `GET /api/v1/auth/csrf` once (deduplicated across parallel requests).
   */
  ensureToken(): Observable<string | null> {
    if (!this.isBrowser) {
      return of(null);
    }

    const cookieToken = this.readCookieToken();
    if (cookieToken) {
      this.fallbackToken = cookieToken;
      this.authStore.markCsrfReady(true);
      return of(cookieToken);
    }

    if (this.inFlight$) {
      return this.inFlight$;
    }

    const context = new HttpContext()
      .set(SKIP_CSRF, true)
      .set(SKIP_AUTH_REDIRECT, true)
      .set(SKIP_ERROR_TOAST, true);

    this.inFlight$ = this.http
      .get<CsrfTokenResponse>(GALLERY_API_CONTRACT.csrfEndpoint, {
        withCredentials: true,
        context,
      })
      .pipe(
        map((resp) => this.readCookieToken() ?? resp?.token ?? this.fallbackToken),
        tap((token) => {
          if (token) {
            this.fallbackToken = token;
            this.authStore.markCsrfReady(true);
          }
        }),
        finalize(() => {
          this.inFlight$ = null;
        }),
        shareReplay(1),
      );

    return this.inFlight$;
  }

  /**
   * Forces a fresh `GET /api/v1/auth/csrf` round-trip so the `XSRF-TOKEN` cookie matches
   * the current authenticated (or anonymous) principal right after sign-in or sign-out.
   */
  refreshToken(): Observable<string | null> {
    if (!this.isBrowser) {
      return of(null);
    }

    this.fallbackToken = null;
    this.inFlight$ = null;

    const context = new HttpContext()
      .set(SKIP_CSRF, true)
      .set(SKIP_AUTH_REDIRECT, true)
      .set(SKIP_ERROR_TOAST, true);

    const req$ = this.http
      .get<CsrfTokenResponse>(GALLERY_API_CONTRACT.csrfEndpoint, {
        withCredentials: true,
        context,
      })
      .pipe(
        map((resp) => this.readCookieToken() ?? resp?.token ?? null),
        tap((token) => {
          if (token) {
            this.fallbackToken = token;
            this.authStore.markCsrfReady(true);
          }
        }),
        finalize(() => {
          if (this.inFlight$ === req$) {
            this.inFlight$ = null;
          }
        }),
        shareReplay(1),
      );

    this.inFlight$ = req$;
    return req$;
  }

  clearCachedToken(): void {
    this.fallbackToken = null;
    this.authStore.markCsrfReady(false);
  }
}
