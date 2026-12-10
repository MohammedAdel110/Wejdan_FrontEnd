import { UserRole } from '../api/api-enums';

/**
 * Exact wire contract of `GET /api/v1/auth/me` (`Gallery.Application.Auth.CurrentUserDto`).
 */
export interface CurrentUserDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly role: UserRole;
  readonly preferredLanguage: string;
  readonly profileCompleted: boolean;
  readonly needsOnboarding: boolean;
  readonly isFlagged: boolean;
  readonly codBlocked: boolean;
}

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';
