import { http } from '@/lib/http';
import type { Page } from '@/lib/apiTypes';
import { priceRangeToBounds } from './searchLogic';
import type { VenueDetail, VenueSearchFilters, VenueSummary } from './types';

export const venueDetailKey = (venueId: string) => ['venue-detail', venueId];

export async function searchVenues(
  filters: VenueSearchFilters,
  size?: number,
  signal?: AbortSignal,
): Promise<VenueSummary[]> {
  const { min, max } = priceRangeToBounds(filters.priceRange);
  // Home asks for a single short page. Search needs every candidate before local ranking.
  const items: VenueSummary[] = [];
  for (let page = 0; ; page++) {
    const { data } = await http.get<Page<VenueSummary>>('/venues', {
      signal,
      params: {
        q: filters.query.trim() || undefined,
        maxDistanceKm: filters.maxDistanceKm ?? undefined,
        minPriceVnd: min,
        maxPriceVnd: max,
        minRating: filters.minRating ?? undefined,
        courtType: filters.courtType ?? undefined,
        amenities: filters.amenities.length > 0 ? filters.amenities.join(',') : undefined,
        availableOnly: filters.availableOnly || undefined,
        sort: filters.sort,
        page,
        size: size ?? 100,
      },
    });
    items.push(...data.items);
    if (size !== undefined || !data.items.length || items.length >= data.totalElements) return items;
  }
}

export async function fetchVenueDetail(venueId: string, signal?: AbortSignal): Promise<VenueDetail> {
  const { data } = await http.get<VenueDetail>(`/venues/${encodeURIComponent(venueId)}`, {
    signal,
  });
  return data;
}

export type VenueReview = {
  id: string;
  courtName: string;
  authorName: string | null;
  attachments?: { position: number; mimeType: string }[];
  rating: number;
  createdAt: string;
  comment: string | null;
  tags: { id: string; label: string }[];
};

export async function fetchVenueReviews(venueId: string, page: number, signal: AbortSignal) {
  const { data } = await http.get<Page<VenueReview>>('/venues/' + encodeURIComponent(venueId) + '/reviews', {
    params: { page, size: 5 }, signal,
  });
  return data;
}
