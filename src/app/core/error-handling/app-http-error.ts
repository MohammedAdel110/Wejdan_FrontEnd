/**
 * Normalized RFC 9457 Problem Details error produced by `errorInterceptor`.
 * Matches `Gallery.Api.Common.ProblemDetailsFactoryExtensions`.
 */
export interface ProblemDetailsPayload {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  traceId?: string;
  correlationId?: string;
  errors?: Record<string, string[]>;
  [extensionKey: string]: unknown;
}

export interface AppHttpError {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly rawDetail?: string;
  readonly title?: string;
  readonly fieldErrors: Readonly<Record<string, readonly string[]>>;
  readonly traceId?: string;
  readonly correlationId?: string;
  readonly retryAfterSeconds?: number;
  readonly extensions: Readonly<Record<string, unknown>>;
}

export function isAppHttpError(value: unknown): value is AppHttpError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    'code' in value &&
    'message' in value &&
    typeof (value as AppHttpError).status === 'number' &&
    typeof (value as AppHttpError).code === 'string' &&
    typeof (value as AppHttpError).message === 'string'
  );
}
