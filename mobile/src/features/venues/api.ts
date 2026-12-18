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
  const { data } = await http.get<Page<VenueSummary>>('/venues', {
    timeout: 2500,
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
      page: 0,
      size: size ?? 50,
    },
  });
  return data.items;
}

export async function fetchVenueDetail(venueId: string, signal?: AbortSignal): Promise<VenueDetail> {
  const { data } = await http.get<VenueDetail>(`/venues/${encodeURIComponent(venueId)}`, {
    timeout: 2500,
    signal,
  });
  return data;
}
