import { RoleNames } from '../../../core/api';
import {
  getDefaultPostLoginRoute,
  isSafeReturnUrl,
  resolvePostLoginDestination,
  resolveSafeReturnUrl,
} from './safe-return-url.util';

describe('safe-return-url.util (Open-Redirect Protection)', () => {
  it('accepts valid same-origin relative return URLs', () => {
    expect(isSafeReturnUrl('/en/checkout')).toBe(true);
    expect(isSafeReturnUrl('/ar/store?category=oil&page=2')).toBe(true);
    expect(isSafeReturnUrl('/en/artworks/nile-sunset#reviews')).toBe(true);
    expect(resolveSafeReturnUrl('  /en/checkout  ', '/en/store')).toBe('/en/checkout');
  });

  it('rejects external URLs, protocol-relative URLs, javascript URIs, and backslash tricks', () => {
    expect(isSafeReturnUrl('//evil.com')).toBe(false);
    expect(isSafeReturnUrl('//evil.com/en/checkout')).toBe(false);
    expect(isSafeReturnUrl('https://evil.com/phish')).toBe(false);
    expect(isSafeReturnUrl('http://evil.com')).toBe(false);
    expect(isSafeReturnUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeReturnUrl('JAVASCRIPT:alert(1)')).toBe(false);
    expect(isSafeReturnUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeReturnUrl('/\\evil.com')).toBe(false);
    expect(isSafeReturnUrl('en/checkout')).toBe(false);
    expect(isSafeReturnUrl('')).toBe(false);
    expect(isSafeReturnUrl(null)).toBe(false);
    expect(isSafeReturnUrl(undefined)).toBe(false);

    expect(resolveSafeReturnUrl('https://evil.com', '/en/store')).toBe('/en/store');
    expect(resolveSafeReturnUrl('//evil.com', '/ar/store')).toBe('/ar/store');
  });

  it('resolves role-compatible post-login destinations and prevents loops or cross-role traps', () => {
    expect(getDefaultPostLoginRoute(RoleNames.Customer, 'en')).toBe('/en/store');
    expect(getDefaultPostLoginRoute(RoleNames.StoreAdmin, 'ar')).toBe('/ar/admin');
    expect(getDefaultPostLoginRoute(RoleNames.SuperAdmin, 'en')).toBe('/en/super');

    expect(resolvePostLoginDestination(RoleNames.Customer, 'en', '/en/checkout')).toBe(
      '/en/checkout',
    );
    expect(resolvePostLoginDestination(RoleNames.Customer, 'en', '/en/admin/orders')).toBe(
      '/en/store',
    );
    expect(resolvePostLoginDestination(RoleNames.Customer, 'en', '/en/sign-in')).toBe('/en/store');
    expect(resolvePostLoginDestination(RoleNames.StoreAdmin, 'en', '/en/admin/orders')).toBe(
      '/en/admin/orders',
    );
    expect(resolvePostLoginDestination(RoleNames.StoreAdmin, 'en', '/en/super/audit')).toBe(
      '/en/admin',
    );
    expect(resolvePostLoginDestination(RoleNames.SuperAdmin, 'en', '/en/super/admins')).toBe(
      '/en/super/admins',
    );
    expect(resolvePostLoginDestination(RoleNames.SuperAdmin, 'en', '//evil.com')).toBe('/en/super');
  });
});
