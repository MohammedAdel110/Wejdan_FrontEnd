import {
  ArtworkAvailability,
  type ArtworkAvailabilityValue,
  EditionType,
  type EditionTypeValue,
  FramingMode,
  type FramingModeValue,
  MediaProcessingStatus,
  type MediaProcessingStatusValue,
  PromoDiscountType,
  type PromoDiscountTypeValue,
  PromoScope,
  type PromoScopeValue,
  PublicationStatus,
  type PublicationStatusValue,
} from '../../../core/api';
import type { UiBadgeVariant } from '../../../shared/ui';
import type { GovernorateDto } from '../../account/data/profile-api.models';

/**
 * Exact Phase F8B backend wire contracts verified against:
 * - `Gallery.Api/Controllers/AdminCatalogControllers.cs`
 * - `Gallery.Api/Controllers/AdminCommerceControllers.cs`
 * - `Gallery.Api/Controllers/AdminAndSuperControllers.cs`
 * - `Gallery.Application/Catalog/CatalogDtos.cs`
 * - `Gallery.Application/Catalog/AdminArtworkCommands.cs`
 * - `Gallery.Application/Catalog/AdminArtworkMediaCommands.cs`
 * - `Gallery.Application/Catalog/CategoriesAndMediumsCommands.cs`
 * - `Gallery.Application/Catalog/HomeBannersAndCuration.cs`
 * - `Gallery.Application/Promotions/PromoCommandsAndQueries.cs`
 * - `Gallery.Application/Settings/CodSettings.cs`
 * - `Gallery.Application/Settings/StoreProfileSettings.cs`
 */

// ============================ CATEGORIES & MEDIUMS ============================

export interface AdminCategoryDto {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly descriptionEn: string;
  readonly descriptionAr: string;
  readonly slug: string;
  readonly coverMediaId: string | null;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface SaveCategoryRequest {
  readonly nameEn: string;
  readonly nameAr: string;
  readonly descriptionEn: string | null;
  readonly descriptionAr: string | null;
  readonly slug: string | null;
  readonly coverMediaId: string | null;
  readonly isActive: boolean;
}

export interface AdminMediumDto {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface SaveMediumRequest {
  readonly nameEn: string;
  readonly nameAr: string;
  readonly isActive: boolean;
}

export interface ReorderIdsRequest {
  readonly orderedIds: readonly string[];
}

// ============================ ARTWORKS, VARIANTS & MEDIA ============================

export interface AdminArtworkVariantDto {
  readonly id: string;
  readonly artworkId: string;
  readonly labelEn: string;
  readonly labelAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly price: number;
  readonly framingSurcharge: number;
  readonly stock: number;
  readonly isActive: boolean;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface ArtworkVariantInput {
  readonly id: string | null;
  readonly labelEn: string;
  readonly labelAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly price: number;
  readonly framingSurcharge: number;
  readonly stock: number;
  readonly isActive: boolean;
}

export interface AdminArtworkMediaDto {
  readonly id: string;
  readonly artworkId: string;
  readonly originalKey: string;
  readonly thumbUrl: string | null;
  readonly cardUrl: string | null;
  readonly detailUrl: string | null;
  readonly zoomUrl: string | null;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly bytes: number;
  readonly contentType: string;
  readonly altEn: string;
  readonly altAr: string;
  readonly sortOrder: number;
  readonly isCover: boolean;
  readonly processingStatus: MediaProcessingStatusValue;
  readonly processingAttempts: number;
  readonly lastProcessingError: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface AdminArtworkSummaryDto {
  readonly id: string;
  readonly categoryId: string;
  readonly categoryNameEn: string;
  readonly categoryNameAr: string;
  readonly mediumId: string;
  readonly mediumNameEn: string;
  readonly mediumNameAr: string;
  readonly titleEn: string;
  readonly titleAr: string;
  readonly slug: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly editionType: EditionTypeValue;
  readonly basePrice: number;
  readonly framingMode: FramingModeValue;
  readonly framingSurcharge: number;
  readonly publicationStatus: PublicationStatusValue;
  readonly availability: ArtworkAvailabilityValue;
  readonly isFeaturedHero: boolean;
  readonly isHighlight: boolean;
  readonly featuredOrder: number;
  readonly variantCount: number;
  readonly mediaCount: number;
  readonly coverThumbUrl: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface AdminArtworkDetailDto {
  readonly id: string;
  readonly categoryId: string;
  readonly categoryNameEn: string;
  readonly categoryNameAr: string;
  readonly mediumId: string;
  readonly mediumNameEn: string;
  readonly mediumNameAr: string;
  readonly titleEn: string;
  readonly titleAr: string;
  readonly descriptionEn: string;
  readonly descriptionAr: string;
  readonly slug: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly editionType: EditionTypeValue;
  readonly basePrice: number;
  readonly framingMode: FramingModeValue;
  readonly framingSurcharge: number;
  readonly publicationStatus: PublicationStatusValue;
  readonly availability: ArtworkAvailabilityValue;
  readonly reservedByOrderId: string | null;
  readonly reservedUntilUtc: string | null;
  readonly isFeaturedHero: boolean;
  readonly isHighlight: boolean;
  readonly featuredOrder: number;
  readonly ratingAverage: number;
  readonly ratingCount: number;
  readonly variants: readonly AdminArtworkVariantDto[];
  readonly media: readonly AdminArtworkMediaDto[];
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface AdminArtworkFilterParams {
  readonly categoryId?: string | null;
  readonly mediumId?: string | null;
  readonly publicationStatus?: PublicationStatusValue | null;
  readonly editionType?: EditionTypeValue | null;
  readonly q?: string | null;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface SaveArtworkRequest {
  readonly categoryId: string;
  readonly mediumId: string;
  readonly titleEn: string | null;
  readonly titleAr: string | null;
  readonly descriptionEn: string | null;
  readonly descriptionAr: string | null;
  readonly slug: string | null;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly editionType: EditionTypeValue;
  readonly basePrice: number;
  readonly framingMode: FramingModeValue;
  readonly framingSurcharge: number;
  readonly variants: readonly ArtworkVariantInput[] | null;
}

export interface ArtworkDeleteResultDto {
  readonly id: string;
  readonly outcome: 'SoftDeleted' | 'Archived' | string;
  readonly publicationStatus: PublicationStatusValue;
}

export interface UpdateArtworkMediaRequest {
  readonly altEn?: string | null;
  readonly altAr?: string | null;
  readonly isCover?: boolean | null;
  readonly sortOrder?: number | null;
}

export interface ReorderArtworkMediaRequest {
  readonly orderedMediaIds: readonly string[];
}

// ============================ PROMO CODES ============================

export interface AdminPromoCodeDto {
  readonly id: string;
  readonly code: string;
  readonly scope: PromoScopeValue;
  readonly artworkId: string | null;
  readonly categoryIds: readonly string[];
  readonly discountType: PromoDiscountTypeValue;
  readonly value: number;
  readonly startsAtUtc: string;
  readonly endsAtUtc: string;
  readonly maxTotalUses: number | null;
  readonly maxUsesPerCustomer: number | null;
  readonly minOrderValue: number | null;
  readonly usedCount: number;
  readonly showOnLanding: boolean;
  readonly isActive: boolean;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface AdminPromoFilterParams {
  readonly isActive?: boolean | null;
  readonly showOnLanding?: boolean | null;
  readonly q?: string | null;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface SavePromoCodeRequest {
  readonly code: string;
  readonly scope: PromoScopeValue;
  readonly artworkId: string | null;
  readonly categoryIds: readonly string[] | null;
  readonly discountType: PromoDiscountTypeValue;
  readonly value: number;
  readonly startsAtUtc: string;
  readonly endsAtUtc: string;
  readonly maxTotalUses: number | null;
  readonly maxUsesPerCustomer: number | null;
  readonly minOrderValue: number | null;
  readonly showOnLanding: boolean;
  readonly isActive: boolean;
}

export interface PromoCodeUsageEntryDto {
  readonly usageId: string;
  readonly orderId: string;
  readonly orderNumber: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly discountAmount: number;
  readonly createdAtUtc: string;
  readonly releasedAtUtc: string | null;
}

export interface PromoCodeUsageReportDto {
  readonly promoCodeId: string;
  readonly code: string;
  readonly usedCount: number;
  readonly totalUsageRecords: number;
  readonly activeUses: number;
  readonly releasedUses: number;
  readonly totalActiveDiscountAmount: number;
  readonly usages: readonly PromoCodeUsageEntryDto[];
}

// ============================ SHIPPING & COD ============================

export interface CodSettingsDto {
  readonly isCodGloballyEnabled: boolean;
  readonly codCeilingEgp: number;
}

export interface AdminShippingConfigDto {
  readonly codSettings: CodSettingsDto;
  readonly rates: readonly GovernorateDto[];
}

export interface UpdateShippingRateRequest {
  readonly fee: number;
  readonly isDeliveryEnabled: boolean;
  readonly isCodEnabled: boolean;
  readonly estimatedDays: number;
}

export interface UpdateCodSettingsRequest {
  readonly isCodGloballyEnabled: boolean;
  readonly codCeilingEgp: number;
}

// ============================ STOREFRONT & SETTINGS ============================

export interface AdminBannerDto {
  readonly id: string;
  readonly textEn: string;
  readonly textAr: string;
  readonly linkUrl: string | null;
  readonly startsAtUtc: string;
  readonly endsAtUtc: string;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface SaveBannerRequest {
  readonly textEn: string;
  readonly textAr: string;
  readonly linkUrl: string | null;
  readonly startsAtUtc: string;
  readonly endsAtUtc: string;
  readonly isActive: boolean;
  readonly sortOrder: number;
}

export interface FeaturedArtworkItemInput {
  readonly artworkId: string;
  readonly isFeaturedHero: boolean;
  readonly isHighlight: boolean;
  readonly featuredOrder: number;
}

export interface UpdateFeaturedCurationRequest {
  readonly items: readonly FeaturedArtworkItemInput[];
}

export interface StoreProfileSettingsDto {
  readonly storeNameEn: string;
  readonly storeNameAr: string;
  readonly logoUrl: string | null;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly whatsAppPhone: string | null;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
  readonly artistNameEn: string | null;
  readonly artistNameAr: string | null;
  readonly artistBioEn: string | null;
  readonly artistBioAr: string | null;
  readonly watermarkText: string;
}

export type UpdateStoreProfileSettingsRequest = StoreProfileSettingsDto;

// ============================ CONSTANTS & HELPERS ============================

export const ARTWORK_MEDIA_LIMITS = {
  maxImages: 10,
  maxBytes: 20 * 1024 * 1024, // 20 MB (ImageUploadLimits.ArtworkMaxBytes)
  maxPixels: 40_000_000, // 40 MP (ImageUploadLimits.DefaultMaxPixels)
  acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as readonly string[],
} as const;

export type ScheduleLifecycleStatus = 'live' | 'scheduled' | 'expired' | 'inactive';

export function getScheduleLifecycleStatus(
  item: {
    readonly isActive: boolean;
    readonly startsAtUtc: string;
    readonly endsAtUtc: string;
  },
  nowMs: number = Date.now(),
): ScheduleLifecycleStatus {
  if (!item.isActive) {
    return 'inactive';
  }
  const start = Date.parse(item.startsAtUtc);
  const end = Date.parse(item.endsAtUtc);
  if (Number.isFinite(start) && nowMs < start) {
    return 'scheduled';
  }
  if (Number.isFinite(end) && nowMs > end) {
    return 'expired';
  }
  return 'live';
}

export function scheduleStatusVariant(status: ScheduleLifecycleStatus): UiBadgeVariant {
  switch (status) {
    case 'live':
      return 'success';
    case 'scheduled':
      return 'info';
    case 'expired':
      return 'warning';
    case 'inactive':
    default:
      return 'neutral';
  }
}

export function publicationStatusKey(status: PublicationStatusValue): string {
  switch (status) {
    case PublicationStatus.Published:
      return 'admin.artworks.status.published';
    case PublicationStatus.Archived:
      return 'admin.artworks.status.archived';
    case PublicationStatus.Draft:
    default:
      return 'admin.artworks.status.draft';
  }
}

export function publicationStatusVariant(status: PublicationStatusValue): UiBadgeVariant {
  switch (status) {
    case PublicationStatus.Published:
      return 'success';
    case PublicationStatus.Archived:
      return 'neutral';
    case PublicationStatus.Draft:
    default:
      return 'warning';
  }
}

export function availabilityStatusKey(status: ArtworkAvailabilityValue): string {
  switch (status) {
    case ArtworkAvailability.Reserved:
      return 'admin.artworks.availability.reserved';
    case ArtworkAvailability.Sold:
      return 'admin.artworks.availability.sold';
    case ArtworkAvailability.Available:
    default:
      return 'admin.artworks.availability.available';
  }
}

export function availabilityStatusVariant(status: ArtworkAvailabilityValue): UiBadgeVariant {
  switch (status) {
    case ArtworkAvailability.Available:
      return 'success';
    case ArtworkAvailability.Reserved:
      return 'warning';
    case ArtworkAvailability.Sold:
    default:
      return 'neutral';
  }
}

export function editionTypeKey(edition: EditionTypeValue): string {
  return edition === EditionType.MultiCopy
    ? 'admin.artworks.edition.multiCopy'
    : 'admin.artworks.edition.original';
}

export function framingModeKey(mode: FramingModeValue): string {
  switch (mode) {
    case FramingMode.Framed:
      return 'admin.artworks.framing.framed';
    case FramingMode.Both:
      return 'admin.artworks.framing.both';
    case FramingMode.Unframed:
    default:
      return 'admin.artworks.framing.unframed';
  }
}

export function mediaStatusKey(status: MediaProcessingStatusValue): string {
  switch (status) {
    case MediaProcessingStatus.Processing:
      return 'admin.artworks.media.statusProcessing';
    case MediaProcessingStatus.Ready:
      return 'admin.artworks.media.statusReady';
    case MediaProcessingStatus.Failed:
      return 'admin.artworks.media.statusFailed';
    case MediaProcessingStatus.Pending:
    default:
      return 'admin.artworks.media.statusPending';
  }
}

export function mediaStatusVariant(status: MediaProcessingStatusValue): UiBadgeVariant {
  switch (status) {
    case MediaProcessingStatus.Ready:
      return 'success';
    case MediaProcessingStatus.Failed:
      return 'danger';
    case MediaProcessingStatus.Processing:
    case MediaProcessingStatus.Pending:
    default:
      return 'info';
  }
}

export function promoScopeKey(scope: PromoScopeValue): string {
  switch (scope) {
    case PromoScope.Categories:
      return 'admin.promos.scope.categories';
    case PromoScope.Artwork:
      return 'admin.promos.scope.artwork';
    case PromoScope.Global:
    default:
      return 'admin.promos.scope.global';
  }
}

export function promoDiscountTypeKey(type: PromoDiscountTypeValue): string {
  return type === PromoDiscountType.Fixed
    ? 'admin.promos.discountType.fixed'
    : 'admin.promos.discountType.percentage';
}

export function slugifyTitle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

// ============================ AFRICA/CAIRO <-> UTC DATE HELPERS ============================

const CAIRO_TZ = 'Africa/Cairo';

function extractCairoParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');

  const rawHour = read('hour');
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: read('minute'),
  };
}

/**
 * Converts a UTC ISO string into a `YYYY-MM-DDTHH:mm` value representing Africa/Cairo wall time
 * (DST-aware via IANA `Africa/Cairo`, never a hardcoded +02:00 offset).
 */
export function utcToCairoDatetimeLocal(utcIso: string | null | undefined): string {
  if (!utcIso) {
    return '';
  }
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const p = extractCairoParts(date);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * Converts an `<input type="datetime-local">` value (`YYYY-MM-DDTHH:mm`) interpreted in
 * `Africa/Cairo` into a UTC ISO-8601 string using iterative IANA offset convergence.
 */
export function cairoDatetimeLocalToUtcIso(localValue: string | null | undefined): string | null {
  if (!localValue) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localValue.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  const targetWallMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidateUtcMs = targetWallMs;

  // Two passes guarantee exact convergence across Africa/Cairo DST transitions
  for (let i = 0; i < 2; i++) {
    const cairoParts = extractCairoParts(new Date(candidateUtcMs));
    const observedWallMs = Date.UTC(
      cairoParts.year,
      cairoParts.month - 1,
      cairoParts.day,
      cairoParts.hour,
      cairoParts.minute,
      0,
      0,
    );
    const diffMs = observedWallMs - targetWallMs;
    if (diffMs === 0) {
      break;
    }
    candidateUtcMs -= diffMs;
  }

  return new Date(candidateUtcMs).toISOString();
}

export type { GovernorateDto };
