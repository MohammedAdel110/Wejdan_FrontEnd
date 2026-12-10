import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { filter } from 'rxjs';
import {
  AppLanguage,
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  TextDirection,
  getDirectionForLanguage,
  isSupportedLanguage,
} from './language.types';

/**
 * Signal-driven bilingual controller (SRS 7.2).
 * - Synchronizes `<html lang dir>` on both SSR (Domino) and Browser.
 * - Persists user preference safely in browser storage.
 * - Switches between `/en/...` and `/ar/...` at runtime without page reload,
 *   preserving path segments, query params, and hash fragment.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly _lang = signal<AppLanguage>(DEFAULT_LANGUAGE);

  readonly lang = this._lang.asReadonly();
  readonly dir = computed<TextDirection>(() => getDirectionForLanguage(this._lang()));
  readonly isRtl = computed(() => this._lang() === 'ar');
  readonly alternateLang = computed<AppLanguage>(() => (this._lang() === 'en' ? 'ar' : 'en'));
  readonly localeCode = computed(() => (this._lang() === 'ar' ? 'ar-EG' : 'en-EG'));

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        const prefixLang = this.extractLangFromUrl(event.urlAfterRedirects);
        if (prefixLang) {
          this.applyLanguage(prefixLang, false);
        }
      });
  }

  /**
   * Resolves the preferred language for root `/` redirects.
   * Uses persisted localStorage preference in browser, falling back to `en`.
   */
  resolvePreferredLanguage(): AppLanguage {
    if (!this.isBrowser) {
      return DEFAULT_LANGUAGE;
    }

    try {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (isSupportedLanguage(saved)) {
        return saved;
      }
    } catch {
      // Storage may be unavailable in restricted contexts
    }

    return DEFAULT_LANGUAGE;
  }

  /**
   * Synchronously applies language to signal, Transloco, and `<html lang dir>`.
   * Safe to invoke inside SSR route guards before template rendering.
   */
  applyLanguage(lang: AppLanguage, persist = true): void {
    const dir = getDirectionForLanguage(lang);

    if (this._lang() !== lang) {
      this._lang.set(lang);
    }

    if (this.transloco.getActiveLang() !== lang) {
      this.transloco.setActiveLang(lang);
    }

    const htmlEl = this.document.documentElement;
    if (htmlEl) {
      htmlEl.setAttribute('lang', lang);
      htmlEl.setAttribute('dir', dir);
    }

    if (persist && this.isBrowser) {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    }
  }

  /**
   * Navigates in-place to the target language URL while preserving
   * route path, query parameters, and URL fragment.
   */
  switchLanguage(targetLang?: AppLanguage): Promise<boolean> {
    const nextLang = targetLang ?? this.alternateLang();
    this.applyLanguage(nextLang, true);

    const urlTree = this.router.parseUrl(this.router.url);
    const primaryGroup = urlTree.root.children['primary'];
    const segments = primaryGroup ? primaryGroup.segments.map((s) => s.path) : [];

    const restSegments =
      segments.length > 0 && isSupportedLanguage(segments[0]) ? segments.slice(1) : segments;

    return this.router.navigate(['/', nextLang, ...restSegments], {
      queryParams: urlTree.queryParams,
      fragment: urlTree.fragment ?? undefined,
    });
  }

  /**
   * Builds a localized route link array: `langLink('store')` -> `['/', 'en', 'store']`.
   */
  link(...segments: string[]): string[] {
    const clean = segments.filter((s) => s.length > 0);
    return ['/', this._lang(), ...clean];
  }

  private extractLangFromUrl(url: string): AppLanguage | null {
    const cleanPath = url.split('?')[0]?.split('#')[0] ?? '';
    const firstSegment = cleanPath.replace(/^\/+/, '').split('/')[0];
    return isSupportedLanguage(firstSegment) ? firstSegment : null;
  }
}
