import { ApiError, http } from '@/lib/http';
import type { Page } from '@/lib/apiTypes';
import { DEMO_VENUES } from './mockData';
import { filterAndSortVenues, priceRangeToBounds } from './searchLogic';
import type { VenueDetail, VenueSearchFilters, VenueSummary } from './types';

export async function searchVenues(filters: VenueSearchFilters): Promise<VenueSummary[]> {
  const { min, max } = priceRangeToBounds(filters.priceRange);
  try {
    const { data } = await http.get<Page<VenueSummary>>('/api/v1/venues', {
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
        size: 50,
      },
    });
    return data.items;
  } catch (err) {
    // Dùng dữ liệu mẫu local khi backend chưa chạy để vẫn kiểm thử được toàn bộ bộ lọc
    if (err instanceof ApiError && (err.kind === 'network' || err.kind === 'timeout')) {
      return filterAndSortVenues(DEMO_VENUES, filters);
    }
    throw err;
  }
}

export async function fetchVenueDetail(venueId: string): Promise<VenueDetail> {
  try {
    const { data } = await http.get<VenueDetail>(`/api/v1/venues/${venueId}`);
    return data;
  } catch (err) {
    if (err instanceof ApiError && (err.kind === 'network' || err.kind === 'timeout')) {
      const found = DEMO_VENUES.find((item) => item.id === venueId);
      if (found) return found;
    }
    throw err;
  }
}
