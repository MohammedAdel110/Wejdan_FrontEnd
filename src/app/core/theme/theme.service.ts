import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, REQUEST, computed, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'wejdan.theme';
export const THEME_COOKIE_NAME = 'wejdan.theme';
const THEME_COOKIE_MAX_AGE = 31536000; // 1 year
const LIGHT_THEME_COLOR = '#FAF8F4';
const DARK_THEME_COLOR = '#11100F';

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function parseThemeFromCookieHeader(
  cookieHeader: string | null | undefined,
): ThemeMode | null {
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) {
      continue;
    }
    const name = pair.slice(0, eqIndex).trim();
    if (name !== THEME_COOKIE_NAME) {
      continue;
    }
    const rawValue = decodeURIComponent(pair.slice(eqIndex + 1).trim()).toLowerCase();
    if (isThemeMode(rawValue)) {
      return rawValue;
    }
  }

  return null;
}

/**
 * SSR-safe, zero-flash signal-based theme controller for Wejdan Gallery.
 * - Reads `wejdan.theme` cookie from Angular SSR `REQUEST` so server-rendered HTML
 *   emits `<html data-theme="dark">` directly with zero white flash.
 * - Persists explicit user choices to both `localStorage` and `wejdan.theme` cookie.
 * - Respects `prefers-color-scheme: dark` on first browser visit when no choice is saved.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly serverRequest = inject(REQUEST, { optional: true });

  private readonly _theme = signal<ThemeMode>('light');
  private hasExplicitPreference = false;

  readonly theme = this._theme.asReadonly();
  readonly isDark = computed(() => this._theme() === 'dark');

  constructor() {
    const initial = this.resolveInitialTheme();
    this.setTheme(initial, false);

    if (this.isBrowser && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemChange = (event: MediaQueryListEvent) => {
        if (!this.hasExplicitPreference) {
          this.setTheme(event.matches ? 'dark' : 'light', false);
        }
      };
      mq.addEventListener('change', handleSystemChange);
    }
  }

  toggle(): void {
    this.setTheme(this._theme() === 'dark' ? 'light' : 'dark', true);
  }

  setTheme(mode: ThemeMode, persist = true): void {
    this._theme.set(mode);
    this.applyToDocument(mode);

    if (persist) {
      this.hasExplicitPreference = true;
      if (this.isBrowser) {
        this.persistInBrowser(mode);
      }
    }
  }

  private resolveInitialTheme(): ThemeMode {
    if (!this.isBrowser) {
      const cookieHeader = this.serverRequest?.headers?.get('cookie') ?? null;
      const fromCookie = parseThemeFromCookieHeader(cookieHeader);
      if (fromCookie) {
        this.hasExplicitPreference = true;
        return fromCookie;
      }
      return 'light';
    }

    // 1. Explicit localStorage preference
    const fromStorage = this.readStorage();
    if (fromStorage) {
      this.hasExplicitPreference = true;
      return fromStorage;
    }

    // 2. Explicit browser cookie preference
    const fromCookie = parseThemeFromCookieHeader(this.document.cookie);
    if (fromCookie) {
      this.hasExplicitPreference = true;
      return fromCookie;
    }

    // 3. SSR-stamped or pre-paint script attribute on <html>
    const fromDom = this.document.documentElement?.getAttribute('data-theme');
    if (isThemeMode(fromDom)) {
      return fromDom;
    }

    // 4. First-visit OS preference
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    return 'light';
  }

  private applyToDocument(mode: ThemeMode): void {
    const html = this.document.documentElement;
    if (html) {
      html.setAttribute('data-theme', mode);
    }

    const themeColorMeta = this.document.head?.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        mode === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR,
      );
    }
  }

  private readStorage(): ThemeMode | null {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return isThemeMode(saved) ? saved : null;
    } catch {
      return null;
    }
  }

  private persistInBrowser(mode: ThemeMode): void {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota or private-mode restrictions
    }

    try {
      this.document.cookie = `${THEME_COOKIE_NAME}=${mode}; Path=/; SameSite=Lax; Max-Age=${THEME_COOKIE_MAX_AGE}`;
    } catch {
      // Ignore restricted cookie contexts
    }
  }
}
