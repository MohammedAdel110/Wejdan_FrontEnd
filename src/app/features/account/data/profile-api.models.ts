/**
 * Exact backend contracts verified against:
 * - `Gallery.Api/Controllers/ProfileAndGovernoratesController.cs`
 * - `Gallery.Application/Profile/ProfileAndAddressCommands.cs`
 */

export interface UpdateProfileRequest {
  readonly fullName: string;
  readonly phone: string;
  readonly preferredLanguage: string;
}

export interface AddressRequest {
  readonly governorateId: string;
  readonly city: string;
  readonly street: string;
  readonly building: string;
  readonly floor: string | null;
  readonly apartment: string | null;
  readonly landmark: string | null;
  readonly isDefault: boolean;
}

export interface AddressDto {
  readonly id: string;
  readonly governorateId: string;
  readonly governorateNameEn: string;
  readonly governorateNameAr: string;
  readonly city: string;
  readonly street: string;
  readonly building: string;
  readonly floor: string | null;
  readonly apartment: string | null;
  readonly landmark: string | null;
  readonly isDefault: boolean;
}

export interface GovernorateDto {
  readonly id: string;
  readonly code: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly shippingFee: number;
  readonly isDeliveryEnabled: boolean;
  readonly isCodEnabled: boolean;
  readonly estimatedDays: number;
}
