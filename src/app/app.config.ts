import { isPlatformBrowser } from '@angular/common';
import {
  provideHttpClient,
  withFetch,
  withInterceptors,
  withNoXsrfProtection,
} from '@angular/common/http';
import {
  ApplicationConfig,
  PLATFORM_ID,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  provideClientHydration,
  withEventReplay,
  withHttpTransferCacheOptions,
} from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { routes } from './app.routes';
import { AuthStore } from './core/auth';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from './core/i18n';
import { credentialsInterceptor, errorInterceptor, languageInterceptor } from './core/interceptors';
import { RealtimeService } from './core/signalr';
import { ThemeService } from './core/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      }),
    ),
    provideClientHydration(
      withEventReplay(),
      withHttpTransferCacheOptions({
        includeHeaders: ['Accept-Language'],
      }),
    ),
    provideHttpClient(
      withFetch(),
      withNoXsrfProtection(),
      withInterceptors([credentialsInterceptor, languageInterceptor, errorInterceptor]),
    ),
    provideTransloco({
      config: {
        availableLangs: [...SUPPORTED_LANGUAGES],
        defaultLang: DEFAULT_LANGUAGE,
        fallbackLang: DEFAULT_LANGUAGE,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslocoBundleLoader,
    }),
    provideAppInitializer(() => {
      // Eagerly synchronize `<html data-theme>` on both SSR (via cookie) and Browser
      inject(ThemeService);

      const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
      if (!isBrowser) {
        return;
      }
      // Non-blocking browser session probe + eager SignalR auth watcher
      const authStore = inject(AuthStore);
      inject(RealtimeService);
      void authStore.initialize();
    }),
  ],
};
