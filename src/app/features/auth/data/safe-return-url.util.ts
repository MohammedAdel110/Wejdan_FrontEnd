import { RoleNames, UserRole } from '../../../core/api';
import { AppLanguage } from '../../../core/i18n';

const AUTH_LOOP_PATTERN =
  /^\/(?:en|ar)\/(?:sign-in|staff\/sign-in|staff\/accept-invite|onboarding)(?:\/|$)/i;
const ADMIN_AREA_PATTERN = /^\/(?:en|ar)\/admin(?:\/|$)/i;
const SUPER_AREA_PATTERN = /^\/(?:en|ar)\/super(?:\/|$)/i;
const ACCOUNT_AREA_PATTERN = /^\/(?:en|ar)\/account(?:\/|$)/i;
const DUMMY_ORIGIN = 'https://wejdan.local';

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Strict open-redirect guard for `returnUrl` query parameters (SRS 12.1).
 * Accepts ONLY same-origin relative paths starting with a single `/` and rejects:
 * - Protocol-relative URLs (`//evil.com`)
 * - Absolute URLs (`https://evil.com`, `http://...`)
 * - Script / data URIs (`javascript:alert(1)`, `data:...`)
 * - Backslash tricks (`/\evil.com`, `\/evil.com`) and control characters
 */
export function isSafeReturnUrl(raw: string | null | undefined): raw is string {
  if (typeof raw !== 'string') {
    return false;
  }

  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith('/')) {
    return false;
  }

  if (trimmed.startsWith('//') || trimmed.includes('\\') || hasControlCharacters(trimmed)) {
    return false;
  }

  try {
    const parsed = new URL(trimmed, DUMMY_ORIGIN);
    if (parsed.origin !== DUMMY_ORIGIN) {
      return false;
    }
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns `raw` trimmed if it passes open-redirect validation, otherwise `fallback`.
 */
export function resolveSafeReturnUrl(raw: string | null | undefined, fallback: string): string {
  return isSafeReturnUrl(raw) ? raw.trim() : fallback;
}

/**
 * Default landing path for each authenticated role when no valid `returnUrl` is present.
 */
export function getDefaultPostLoginRoute(
  role: UserRole | null | undefined,
  lang: AppLanguage,
): string {
  switch (role) {
    case RoleNames.StoreAdmin:
      return `/${lang}/admin`;
    case RoleNames.SuperAdmin:
      return `/${lang}/super`;
    case RoleNames.Customer:
    default:
      return `/${lang}/store`;
  }
}

/**
 * Resolves a role-compatible, open-redirect-safe destination after authentication.
 * Prevents auth redirect loops and cross-role landing traps (e.g. a Customer returning to `/admin`).
 */
export function resolvePostLoginDestination(
  role: UserRole | null | undefined,
  lang: AppLanguage,
  rawReturnUrl: string | null | undefined,
): string {
  const fallback = getDefaultPostLoginRoute(role, lang);
  if (!isSafeReturnUrl(rawReturnUrl)) {
    return fallback;
  }

  const trimmed = rawReturnUrl.trim();
  const pathOnly = trimmed.split(/[?#]/)[0] ?? '';

  if (AUTH_LOOP_PATTERN.test(pathOnly)) {
    return fallback;
  }

  if (role === RoleNames.StoreAdmin) {
    if (SUPER_AREA_PATTERN.test(pathOnly) || ACCOUNT_AREA_PATTERN.test(pathOnly)) {
      return fallback;
    }
    return trimmed;
  }

  if (role === RoleNames.SuperAdmin) {
    if (ADMIN_AREA_PATTERN.test(pathOnly) || ACCOUNT_AREA_PATTERN.test(pathOnly)) {
      return fallback;
    }
    return trimmed;
  }

  // Customer
  if (ADMIN_AREA_PATTERN.test(pathOnly) || SUPER_AREA_PATTERN.test(pathOnly)) {
    return fallback;
  }
  return trimmed;
}
