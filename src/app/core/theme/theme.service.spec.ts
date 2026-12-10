import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID, REQUEST, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';
import { TranslocoBundleLoader } from '../i18n';
import { BrandLogoComponent } from '../../shared/ui/brand-logo/brand-logo.component';
import {
  THEME_COOKIE_NAME,
  THEME_STORAGE_KEY,
  ThemeService,
  parseThemeFromCookieHeader,
} from './theme.service';

describe('ThemeService (Phase F3.5)', () => {
  beforeEach(() => {
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.cookie = `${THEME_COOKIE_NAME}=; Path=/; Max-Age=0`;
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.cookie = `${THEME_COOKIE_NAME}=; Path=/; Max-Age=0`;
    document.documentElement.setAttribute('data-theme', 'light');
  });

  it('parses wejdan.theme cookie values accurately and ignores invalid values', () => {
    expect(parseThemeFromCookieHeader('foo=bar; wejdan.theme=dark; baz=1')).toBe('dark');
    expect(parseThemeFromCookieHeader('wejdan.theme=light')).toBe('light');
    expect(parseThemeFromCookieHeader('wejdan.theme=sepia')).toBeNull();
    expect(parseThemeFromCookieHeader(null)).toBeNull();
  });

  it('toggles theme, updates <html data-theme>, and persists to localStorage and cookie', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ThemeService);
    const doc = TestBed.inject(DOCUMENT);

    service.setTheme('light', true);
    expect(service.theme()).toBe('light');
    expect(service.isDark()).toBe(false);
    expect(doc.documentElement.getAttribute('data-theme')).toBe('light');

    service.toggle();
    expect(service.theme()).toBe('dark');
    expect(service.isDark()).toBe(true);
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(doc.cookie).toContain(`${THEME_COOKIE_NAME}=dark`);

    service.toggle();
    expect(service.theme()).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(doc.cookie).toContain(`${THEME_COOKIE_NAME}=light`);
  });

  it('reads wejdan.theme=dark cookie safely during SSR and stamps <html data-theme="dark">', () => {
    const fakeServerRequest = new Request('http://localhost:4000/en', {
      headers: { cookie: 'wejdan.theme=dark' },
    });

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: REQUEST, useValue: fakeServerRequest },
      ],
    });

    const service = TestBed.inject(ThemeService);
    const doc = TestBed.inject(DOCUMENT);

    expect(service.theme()).toBe('dark');
    expect(service.isDark()).toBe(true);
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('automatically switches BrandLogoComponent asset between light and dark calligraphy PNGs', () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
      ],
    });

    const theme = TestBed.inject(ThemeService);
    theme.setTheme('light', false);

    const fixture = TestBed.createComponent(BrandLogoComponent);
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('/brand/wejdan-logo-header.png');

    theme.setTheme('dark', false);
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe('/brand/wejdan-logo-header-dark.png');
  });
});
