import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { GALLERY_API_CONTRACT } from '../interceptors/backend-contract';

export type QueryParamValue =
  string | number | boolean | null | undefined | readonly (string | number | boolean)[];

export type QueryParamsRecord = Record<string, QueryParamValue>;

export interface ApiRequestOptions {
  readonly params?: QueryParamsRecord;
  readonly headers?: HttpHeaders | Record<string, string>;
  readonly context?: HttpContext;
  readonly idempotencyKey?: string;
}

/**
 * Typed same-origin HTTP wrapper targeting `/api/v1`.
 * Relative URLs guarantee identical behavior across SSR, dev proxy, and production reverse proxy.
 */
@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly http = inject(HttpClient);
  private readonly basePrefix = GALLERY_API_CONTRACT.apiPrefix;

  get<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.get<T>(this.resolveUrl(path), this.buildOptions(options));
  }

  post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: ApiRequestOptions,
  ): Observable<TResponse> {
    return this.http.post<TResponse>(
      this.resolveUrl(path),
      body ?? null,
      this.buildOptions(options),
    );
  }

  put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: ApiRequestOptions,
  ): Observable<TResponse> {
    return this.http.put<TResponse>(
      this.resolveUrl(path),
      body ?? null,
      this.buildOptions(options),
    );
  }

  patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: ApiRequestOptions,
  ): Observable<TResponse> {
    return this.http.patch<TResponse>(
      this.resolveUrl(path),
      body ?? null,
      this.buildOptions(options),
    );
  }

  delete<TResponse = void>(path: string, options?: ApiRequestOptions): Observable<TResponse> {
    return this.http.delete<TResponse>(this.resolveUrl(path), this.buildOptions(options));
  }

  private resolveUrl(path: string): string {
    if (path.startsWith('/api/')) {
      return path;
    }
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${this.basePrefix}${normalized}`;
  }

  private buildOptions(options?: ApiRequestOptions): {
    params?: HttpParams;
    headers?: HttpHeaders;
    context?: HttpContext;
  } {
    let params: HttpParams | undefined;
    if (options?.params) {
      let built = new HttpParams();
      for (const [key, value] of Object.entries(options.params)) {
        if (value === null || value === undefined || value === '') {
          continue;
        }
        if (Array.isArray(value)) {
          for (const item of value) {
            built = built.append(key, String(item));
          }
        } else {
          built = built.set(key, String(value));
        }
      }
      params = built;
    }

    let headers: HttpHeaders | undefined;
    if (options?.headers instanceof HttpHeaders) {
      headers = options.headers;
    } else if (options?.headers) {
      headers = new HttpHeaders(options.headers);
    }

    if (options?.idempotencyKey) {
      headers = (headers ?? new HttpHeaders()).set('Idempotency-Key', options.idempotencyKey);
    }

    return {
      params,
      headers,
      context: options?.context,
    };
  }
}
