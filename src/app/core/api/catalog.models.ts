import type {
  ArtworkAvailabilityValue,
  EditionTypeValue,
  FramingModeValue,
  PromoDiscountTypeValue,
  PromoScopeValue,
} from './api-enums';

export interface PublicCategoryDto {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly slug: string;
  readonly coverMediaId: string | null;
  readonly sortOrder: number;
}

export interface PublicMediumDto {
  readonly id: string;
  readonly name: string;
  readonly sortOrder: number;
}

export interface PublicArtworkMediaDto {
  readonly id: string;
  readonly thumbUrl: string;
  readonly cardUrl: string;
  readonly detailUrl: string;
  readonly zoomUrl: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly alt: string;
  readonly sortOrder: number;
  readonly isCover: boolean;
}

export interface PublicArtworkVariantDto {
  readonly id: string;
  readonly label: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly price: number;
  readonly framingSurcharge: number;
  readonly stock: number;
  readonly inStock: boolean;
}

export interface PublicArtworkCardDto {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly categorySlug: string;
  readonly mediumId: string;
  readonly mediumName: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly editionType: EditionTypeValue;
  readonly basePrice: number;
  readonly framingMode: FramingModeValue;
  readonly framingSurcharge: number;
  readonly availability: ArtworkAvailabilityValue;
  readonly isAvailableForPurchase: boolean;
  readonly isSoldOriginal: boolean;
  readonly ratingAverage: number;
  readonly ratingCount: number;
  readonly coverImage: PublicArtworkMediaDto | null;
  readonly createdAtUtc: string;
}

export interface PublicArtworkDetailDto {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly categorySlug: string;
  readonly mediumId: string;
  readonly mediumName: string;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly editionType: EditionTypeValue;
  readonly basePrice: number;
  readonly framingMode: FramingModeValue;
  readonly framingSurcharge: number;
  readonly availability: ArtworkAvailabilityValue;
  readonly isAvailableForPurchase: boolean;
  readonly isSoldOriginal: boolean;
  readonly isFeaturedHero: boolean;
  readonly isHighlight: boolean;
  readonly ratingAverage: number;
  readonly ratingCount: number;
  readonly variants: readonly PublicArtworkVariantDto[];
  readonly media: readonly PublicArtworkMediaDto[];
  readonly createdAtUtc: string;
}

export interface PublicReviewDto {
  readonly id: string;
  readonly artworkId: string;
  readonly reviewerName: string;
  readonly rating: number;
  readonly text: string;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface PublicBannerDto {
  readonly id: string;
  readonly text: string;
  readonly linkUrl: string | null;
  readonly sortOrder: number;
}

export interface PublicStoreIntroDto {
  readonly storeName: string;
  readonly logoUrl: string | null;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly whatsAppPhone: string | null;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
  readonly artistName: string | null;
  readonly artistBio: string | null;
}

export interface PublicPromotedCodeDto {
  readonly code: string;
  readonly description: string;
  readonly discountType: PromoDiscountTypeValue;
  readonly value: number;
  readonly scope: PromoScopeValue;
  readonly minOrderValue: number | null;
  readonly endsAtUtc: string;
}

export interface HomeResponseDto {
  readonly heroArtworks: readonly PublicArtworkCardDto[];
  readonly highlights: readonly PublicArtworkCardDto[];
  readonly banners: readonly PublicBannerDto[];
  readonly storeIntro: PublicStoreIntroDto;
  readonly promotedCodes: readonly PublicPromotedCodeDto[];
}

export type CatalogFramingFilter = 'Unframed' | 'Framed' | 'Both';
export type CatalogAvailabilityFilter = 'All' | 'Available' | 'SoldPortfolio';
export type CatalogSortOption = 'newest' | 'priceAsc' | 'priceDesc';

/**
 * Exact backend query parameters for `GET /api/v1/artworks`
 * verified against `PublicCatalogController.ListArtworks`.
 */
export interface PublicArtworksQuery {
  readonly category?: string;
  readonly medium?: string;
  readonly minPrice?: number;
  readonly maxPrice?: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly minHeight?: number;
  readonly maxHeight?: number;
  readonly framing?: CatalogFramingFilter;
  readonly availability?: CatalogAvailabilityFilter;
  readonly q?: string;
  readonly sort?: CatalogSortOption;
  readonly page?: number;
  readonly pageSize?: number;
}
