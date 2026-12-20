export type CourtType = 'INDOOR' | 'OUTDOOR' | 'MIXED';
export type VenueSort = 'relevance' | 'price_asc' | 'rating_desc' | 'distance_asc';
export type PriceRangeKey = 'ALL' | 'UNDER_100K' | '100K_150K' | 'OVER_150K';

export interface PublicCourt {
  imageUrls?: string[];
  id: string;
  venueId: string;
  name: string;
  description: string | null;
  hourlyPriceVnd: string;
  openingTime?: string;
  closingTime?: string;
}

export interface VenueSummary {
  coverUrl?: string | null;
  id: string;
  name: string;
  address: string;
  contactPhone: string;
  description: string | null;
  courtType: CourtType;
  amenities: string[];
  rating: number;
  reviewCount: number;
  distanceKm: number;
  minPriceVnd: string;
  maxPriceVnd: string;
  activeCourtCount: number;
  availableSlotsToday: number;
  openingTime: string;
  closingTime: string;
  matchedCourtNames: string[];
  courts?: PublicCourt[];
}

export interface VenueDetail extends VenueSummary {
  courts: PublicCourt[];
}

export interface VenueSearchFilters {
  query: string;
  maxDistanceKm: number | null;
  priceRange: PriceRangeKey;
  minRating: number | null;
  courtType: CourtType | null;
  amenities: string[];
  availableOnly: boolean;
  sort: VenueSort;
}

export const DEFAULT_VENUE_FILTERS: VenueSearchFilters = {
  query: '',
  maxDistanceKm: null,
  priceRange: 'ALL',
  minRating: null,
  courtType: null,
  amenities: [],
  availableOnly: false,
  sort: 'relevance',
};

export const AMENITY_OPTIONS = [
  'Bãi đỗ xe',
  'Điều hòa',
  'Thuê vợt',
  'Căn tin',
  'Phòng tắm',
  'Wifi',
] as const;
