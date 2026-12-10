import type { CurrentUserDto } from '../../../core/auth';

/**
 * Exact backend authentication DTOs verified against:
 * - `Gallery.Api/Controllers/AuthController.cs`
 * - `Gallery.Application/Auth/AuthDtos.cs`
 * - `Gallery.Application/Auth/StaffAuthCommands.cs`
 */

export interface GoogleSignInRequest {
  readonly idToken: string;
  readonly preferredLanguage?: string | null;
}

export interface GoogleSignInResponse {
  readonly user: CurrentUserDto;
  readonly needsOnboarding: boolean;
}

export interface StaffLoginRequest {
  readonly email: string;
  readonly password: string;
}

export interface StaffLoginResponse {
  readonly requiresTwoFactor: boolean;
  readonly challengeToken: string;
}

export interface StaffTwoFactorRequest {
  readonly challengeToken: string;
  readonly code: string;
}

export interface StaffAcceptInviteRequest {
  readonly token: string;
  readonly password: string;
  readonly fullName?: string | null;
}

export interface StaffAcceptInviteResponse {
  readonly userId: string;
  readonly email: string;
  readonly otpAuthUri: string;
  readonly manualEntryKey: string;
  readonly recoveryCodes: readonly string[];
}
