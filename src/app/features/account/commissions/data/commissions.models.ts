import {
  CustomQuoteStatus,
  type CustomQuoteStatusValue,
  CustomRequestStatus,
  type CustomRequestStatusValue,
} from '../../../../core/api';
import type { UiBadgeVariant } from '../../../../shared/ui';

/**
 * Exact backend contracts verified against:
 * - `Gallery.Api/Controllers/CommissionsControllers.cs` (`CustomerCommissionsController`)
 * - `Gallery.Application/Commissions/CommissionDtos.cs`
 * - `Gallery.Application/Commissions/CustomerCommissionCommandsAndQueries.cs`
 * - `Gallery.Domain/Entities/CustomRequest.cs`
 */

export const COMMISSION_LIMITS = {
  maxBytes: 10 * 1024 * 1024, // 10 MB
  maxMegapixels: 40_000_000, // 40 MP
  minDimensionCm: 10,
  maxDimensionCm: 300,
  maxNotesLength: 2000,
  maxOpenRequests: 3,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
} as const;

export interface DimensionPreset {
  readonly id: string;
  readonly widthCm: number;
  readonly heightCm: number;
}

export const COMMISSION_DIMENSION_PRESETS: readonly DimensionPreset[] = [
  { id: '40x50', widthCm: 40, heightCm: 50 },
  { id: '50x70', widthCm: 50, heightCm: 70 },
  { id: '60x80', widthCm: 60, heightCm: 80 },
  { id: '80x100', widthCm: 80, heightCm: 100 },
  { id: '100x120', widthCm: 100, heightCm: 120 },
];

export interface CustomQuoteDto {
  readonly id: string;
  readonly version: number;
  readonly totalPrice: number;
  readonly depositPercent: number;
  readonly depositAmount: number;
  readonly durationDays: number;
  readonly message: string | null;
  readonly validUntilUtc: string;
  readonly status: CustomQuoteStatusValue;
  readonly createdAtUtc: string;
}

export interface CustomRequestSummaryDto {
  readonly id: string;
  readonly mediumId: string;
  readonly mediumNameEn: string;
  readonly mediumNameAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly wantsFrame: boolean;
  readonly status: CustomRequestStatusValue;
  readonly orderId: string | null;
  readonly latestQuote: CustomQuoteDto | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface CustomRequestDetailDto {
  readonly id: string;
  readonly customerId: string;
  readonly mediumId: string;
  readonly mediumNameEn: string;
  readonly mediumNameAr: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly wantsFrame: boolean;
  readonly notes: string;
  readonly status: CustomRequestStatusValue;
  readonly declineReason: string | null;
  readonly orderId: string | null;
  readonly referenceImageUrl: string;
  readonly quotes: readonly CustomQuoteDto[];
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface SubmitCommissionPayload {
  readonly file: File;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly mediumId: string;
  readonly wantsFrame: boolean;
  readonly notes: string;
}

export interface ApproveCommissionQuoteRequest {
  readonly addressId: string;
  readonly quoteVersion?: number | null;
}

export type ImageValidationErrorCode =
  | 'IMAGE_UNSUPPORTED_FORMAT'
  | 'IMAGE_TOO_LARGE'
  | 'IMAGE_MEGAPIXELS_EXCEEDED'
  | 'IMAGE_DECODE_FAILED';

export function validateCommissionFileBasics(file: File): ImageValidationErrorCode | null {
  const mime = (file.type || '').toLowerCase();
  const allowed: readonly string[] = COMMISSION_LIMITS.allowedMimeTypes;
  if (!allowed.includes(mime)) {
    return 'IMAGE_UNSUPPORTED_FORMAT';
  }
  if (file.size <= 0) {
    return 'IMAGE_DECODE_FAILED';
  }
  if (file.size > COMMISSION_LIMITS.maxBytes) {
    return 'IMAGE_TOO_LARGE';
  }
  return null;
}

export function validateImageMegapixels(
  widthPx: number,
  heightPx: number,
): ImageValidationErrorCode | null {
  if (!Number.isFinite(widthPx) || !Number.isFinite(heightPx) || widthPx <= 0 || heightPx <= 0) {
    return 'IMAGE_DECODE_FAILED';
  }
  if (widthPx * heightPx > COMMISSION_LIMITS.maxMegapixels) {
    return 'IMAGE_MEGAPIXELS_EXCEEDED';
  }
  return null;
}

export function commissionStatusKey(status: CustomRequestStatusValue): string {
  switch (status) {
    case CustomRequestStatus.Submitted:
      return 'commissions.status.submitted';
    case CustomRequestStatus.Declined:
      return 'commissions.status.declined';
    case CustomRequestStatus.Quoted:
      return 'commissions.status.quoted';
    case CustomRequestStatus.QuoteRejected:
      return 'commissions.status.quoteRejected';
    case CustomRequestStatus.QuoteExpired:
      return 'commissions.status.quoteExpired';
    case CustomRequestStatus.AwaitingDeposit:
      return 'commissions.status.awaitingDeposit';
    case CustomRequestStatus.Converted:
      return 'commissions.status.converted';
    case CustomRequestStatus.Withdrawn:
      return 'commissions.status.withdrawn';
    default:
      return 'commissions.status.submitted';
  }
}

export function commissionStatusVariant(status: CustomRequestStatusValue): UiBadgeVariant {
  switch (status) {
    case CustomRequestStatus.Converted:
      return 'success';
    case CustomRequestStatus.Quoted:
    case CustomRequestStatus.AwaitingDeposit:
      return 'info';
    case CustomRequestStatus.Submitted:
      return 'warning';
    case CustomRequestStatus.Declined:
    case CustomRequestStatus.QuoteRejected:
    case CustomRequestStatus.QuoteExpired:
      return 'danger';
    case CustomRequestStatus.Withdrawn:
    default:
      return 'neutral';
  }
}

export function quoteStatusKey(status: CustomQuoteStatusValue): string {
  switch (status) {
    case CustomQuoteStatus.Active:
      return 'commissions.quoteStatus.active';
    case CustomQuoteStatus.Superseded:
      return 'commissions.quoteStatus.superseded';
    case CustomQuoteStatus.Approved:
      return 'commissions.quoteStatus.approved';
    case CustomQuoteStatus.Rejected:
      return 'commissions.quoteStatus.rejected';
    case CustomQuoteStatus.Expired:
      return 'commissions.quoteStatus.expired';
    default:
      return 'commissions.quoteStatus.active';
  }
}

export function quoteStatusVariant(status: CustomQuoteStatusValue): UiBadgeVariant {
  switch (status) {
    case CustomQuoteStatus.Active:
      return 'info';
    case CustomQuoteStatus.Approved:
      return 'success';
    case CustomQuoteStatus.Rejected:
    case CustomQuoteStatus.Expired:
      return 'danger';
    case CustomQuoteStatus.Superseded:
    default:
      return 'neutral';
  }
}

export function findLatestQuote(quotes: readonly CustomQuoteDto[]): CustomQuoteDto | null {
  if (quotes.length === 0) {
    return null;
  }
  return [...quotes].sort((a, b) => b.version - a.version)[0] ?? null;
}

/**
 * FR-COM-06 & FR-COM-07: Only the latest active quote (within validity window)
 * on a `Quoted` commission request is payable/approvable.
 */
export function findPayableActiveQuote(
  request: Pick<CustomRequestDetailDto, 'status' | 'quotes'>,
  nowMs = Date.now(),
): CustomQuoteDto | null {
  if (request.status !== CustomRequestStatus.Quoted) {
    return null;
  }
  const latest = findLatestQuote(request.quotes);
  if (!latest || latest.status !== CustomQuoteStatus.Active) {
    return null;
  }
  const validUntilMs = Date.parse(latest.validUntilUtc);
  if (!Number.isFinite(validUntilMs) || validUntilMs <= nowMs) {
    return null;
  }
  return latest;
}

export function computeRemainingPaintingBalance(
  quote: Pick<CustomQuoteDto, 'totalPrice' | 'depositAmount'>,
): number {
  return Math.max(0, Math.round((quote.totalPrice - quote.depositAmount) * 100) / 100);
}
