import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Subscription, catchError, forkJoin, of } from 'rxjs';
import {
  CatalogApiService,
  HomeResponseDto,
  PublicArtworkCardDto,
  PublicBannerDto,
  PublicCategoryDto,
  PublicPromotedCodeDto,
  PublicStoreIntroDto,
} from '../../../core/api';
import { AppHttpError } from '../../../core/error-handling';
import { AppLanguage, LanguageService } from '../../../core/i18n';
import { ToastService } from '../../../shared/ui';

@Injectable({ providedIn: 'root' })
export class HomeStore {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _home = signal<HomeResponseDto | null>(null);
  private readonly _categories = signal<readonly PublicCategoryDto[]>([]);
  private readonly _copiedCode = signal<string | null>(null);

  private activeSub: Subscription | null = null;
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;
  private loadedLang: AppLanguage | null = null;

  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();
  readonly home = this._home.asReadonly();
  readonly categories = this._categories.asReadonly();
  readonly copiedCode = this._copiedCode.asReadonly();

  readonly banners = computed<readonly PublicBannerDto[]>(() => {
    const list = this._home()?.banners ?? [];
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  });

  readonly activeBanner = computed<PublicBannerDto | null>(() => this.banners()[0] ?? null);

  readonly heroArtworks = computed<readonly PublicArtworkCardDto[]>(
    () => this._home()?.heroArtworks ?? [],
  );

  readonly highlights = computed<readonly PublicArtworkCardDto[]>(
    () => this._home()?.highlights ?? [],
  );

  readonly promotedCodes = computed<readonly PublicPromotedCodeDto[]>(
    () => this._home()?.promotedCodes ?? [],
  );

  readonly storeIntro = computed<PublicStoreIntroDto | null>(
    () => this._home()?.storeIntro ?? null,
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.activeSub?.unsubscribe();
      if (this.copiedTimer !== null) {
        clearTimeout(this.copiedTimer);
      }
    });
  }

  load(force = false): void {
    const currentLang = this.language.lang();
    if (!force && this._loaded() && this.loadedLang === currentLang && !this._error()) {
      return;
    }

    this.activeSub?.unsubscribe();
    this._loading.set(true);
    this._error.set(null);

    this.activeSub = forkJoin({
      home: this.catalogApi.getHome(),
      categories: this.catalogApi.getCategories().pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ home, categories }) => {
        this._home.set(home);
        this._categories.set([...categories].sort((a, b) => a.sortOrder - b.sortOrder));
        this.loadedLang = currentLang;
        this._loaded.set(true);
        this._loading.set(false);
      },
      error: (err: AppHttpError) => {
        this._error.set(err);
        this._loading.set(false);
      },
    });
  }

  reload(): void {
    this.load(true);
  }

  async copyPromoCode(code: string): Promise<boolean> {
    const normalized = code.trim();
    if (!normalized) {
      return false;
    }

    let copied = false;
    if (this.isBrowser) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(normalized);
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied) {
        copied = this.fallbackExecCopy(normalized);
      }
    }

    if (copied) {
      this._copiedCode.set(normalized);
      if (this.copiedTimer !== null) {
        clearTimeout(this.copiedTimer);
      }
      this.copiedTimer = setTimeout(() => {
        this._copiedCode.set(null);
      }, 2500);

      this.toast.success(this.transloco.translate('home.promo.copiedToast', { code: normalized }), {
        durationMs: 3200,
      });
    }

    return copied;
  }

  private fallbackExecCopy(text: string): boolean {
    try {
      const textarea = this.document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      this.document.body.appendChild(textarea);
      textarea.select();
      const result = this.document.execCommand('copy');
      this.document.body.removeChild(textarea);
      return result;
    } catch {
      return false;
    }
  }
}
