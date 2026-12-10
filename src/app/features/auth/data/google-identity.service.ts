import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, InjectionToken, PLATFORM_ID, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import type { AppLanguage } from '../../../core/i18n';

export interface GoogleCredentialResponse {
  readonly credential?: string;
  readonly select_by?: string;
}

export interface GoogleIdConfiguration {
  readonly client_id: string;
  readonly callback: (response: GoogleCredentialResponse) => void;
  readonly ux_mode?: 'popup' | 'redirect';
  readonly context?: 'signin' | 'signup' | 'use';
  readonly auto_select?: boolean;
  readonly cancel_on_tap_outside?: boolean;
}

export interface GoogleRenderButtonOptions {
  readonly type?: 'standard' | 'icon';
  readonly theme?: 'outline' | 'filled_blue' | 'filled_black';
  readonly size?: 'large' | 'medium' | 'small';
  readonly text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  readonly shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  readonly logo_alignment?: 'left' | 'center';
  readonly width?: number | string;
  readonly locale?: string;
}

interface GoogleAccountsIdApi {
  initialize(config: GoogleIdConfiguration): void;
  renderButton(parent: HTMLElement, options: GoogleRenderButtonOptions): void;
  cancel?(): void;
}

interface GlobalWithGoogle {
  google?: {
    accounts?: {
      id?: GoogleAccountsIdApi;
    };
  };
  __WEJDAN_CONFIG__?: {
    googleClientId?: string;
  };
}

export type GoogleButtonMountStatus = 'ready' | 'not-configured' | 'load-failed';

export const GOOGLE_CLIENT_ID_RESOLVER = new InjectionToken<() => string>(
  'GOOGLE_CLIENT_ID_RESOLVER',
  {
    providedIn: 'root',
    factory: () => () => {
      const runtime = (globalThis as unknown as GlobalWithGoogle).__WEJDAN_CONFIG__?.googleClientId;
      return (runtime ?? environment.googleClientId ?? '').trim();
    },
  },
);

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GIS_SCRIPT_ID = 'wejdan-google-gsi-client';

/**
 * Browser-only lazy loader & wrapper for Google Identity Services (`accounts.google.com/gsi/client`).
 * - Never injects external scripts during SSR or when `googleClientId` is an unconfigured placeholder.
 * - Reuses a single script load promise across navigations and locale/theme re-renders.
 */
@Injectable({ providedIn: 'root' })
export class GoogleIdentityService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly resolveClientId = inject(GOOGLE_CLIENT_ID_RESOLVER);

  private scriptLoadPromise: Promise<boolean> | null = null;

  getClientId(): string {
    return this.resolveClientId();
  }

  isConfigured(): boolean {
    const id = this.getClientId();
    return id.length > 0 && !id.toUpperCase().includes('CHANGE_ME');
  }

  async renderSignInButton(
    container: HTMLElement,
    options: {
      readonly locale: AppLanguage;
      readonly isDark: boolean;
      readonly onCredential: (idToken: string) => void;
    },
  ): Promise<GoogleButtonMountStatus> {
    if (!this.isBrowser) {
      return 'not-configured';
    }

    if (!this.isConfigured()) {
      return 'not-configured';
    }

    const loaded = await this.loadScript();
    const gsi = (globalThis as unknown as GlobalWithGoogle).google?.accounts?.id;
    if (!loaded || !gsi) {
      return 'load-failed';
    }

    container.innerHTML = '';

    gsi.initialize({
      client_id: this.getClientId(),
      callback: (response) => {
        if (response.credential) {
          options.onCredential(response.credential);
        }
      },
      ux_mode: 'popup',
      context: 'signin',
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    const width = Math.min(360, Math.max(240, Math.floor(container.clientWidth || 320)));

    gsi.renderButton(container, {
      type: 'standard',
      theme: options.isDark ? 'filled_black' : 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      width,
      locale: options.locale === 'ar' ? 'ar' : 'en',
    });

    return 'ready';
  }

  private loadScript(): Promise<boolean> {
    if (!this.isBrowser) {
      return Promise.resolve(false);
    }

    if ((globalThis as unknown as GlobalWithGoogle).google?.accounts?.id) {
      return Promise.resolve(true);
    }

    if (this.scriptLoadPromise) {
      return this.scriptLoadPromise;
    }

    this.scriptLoadPromise = new Promise<boolean>((resolve) => {
      const existing = this.document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
      if (existing) {
        if ((globalThis as unknown as GlobalWithGoogle).google?.accounts?.id) {
          resolve(true);
          return;
        }
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        return;
      }

      const script = this.document.createElement('script');
      script.id = GIS_SCRIPT_ID;
      script.src = GIS_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        this.scriptLoadPromise = null;
        resolve(false);
      };

      this.document.head.appendChild(script);
    });

    return this.scriptLoadPromise;
  }
}
