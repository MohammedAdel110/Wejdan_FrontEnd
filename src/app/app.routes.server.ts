import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * SRS Section 0.1 & 7.3 Rendering Strategy:
 * - Public storefront routes & localized error pages (`/forbidden`, `/not-found`)
 *   render via SSR (`RenderMode.Server`) for SEO & NFR-10.
 * - Authenticated & transactional portals (`/account`, `/admin`, `/super`,
 *   `/checkout`, `/onboarding`, `/payment`, `/cart`, `/sign-in`, `/staff/sign-in`)
 *   render purely on the client (`RenderMode.Client`).
 */
export const serverRoutes: ServerRoute[] = [
  { path: ':lang/account', renderMode: RenderMode.Client },
  { path: ':lang/account/**', renderMode: RenderMode.Client },
  { path: ':lang/admin', renderMode: RenderMode.Client },
  { path: ':lang/admin/**', renderMode: RenderMode.Client },
  { path: ':lang/super', renderMode: RenderMode.Client },
  { path: ':lang/super/**', renderMode: RenderMode.Client },
  { path: ':lang/checkout', renderMode: RenderMode.Client },
  { path: ':lang/checkout/**', renderMode: RenderMode.Client },
  { path: ':lang/commission', renderMode: RenderMode.Client },
  { path: ':lang/commission/**', renderMode: RenderMode.Client },
  { path: ':lang/onboarding', renderMode: RenderMode.Client },
  { path: ':lang/payment/**', renderMode: RenderMode.Client },
  { path: ':lang/cart', renderMode: RenderMode.Client },
  { path: ':lang/sign-in', renderMode: RenderMode.Client },
  { path: ':lang/staff/sign-in', renderMode: RenderMode.Client },
  { path: ':lang/staff/accept-invite', renderMode: RenderMode.Client },
  { path: ':lang/privacy', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Server },
];
