import { ApiError, http } from '@/lib/http';
import type { Page } from '@/lib/apiTypes';
import { DEMO_VENUES } from './mockData';
import { filterAndSortVenues, priceRangeToBounds } from './searchLogic';
import type { VenueDetail, VenueSearchFilters, VenueSummary } from './types';

let backendHasVenues: boolean | null = null;

export async function searchVenues(filters: VenueSearchFilters): Promise<VenueSummary[]> {
  if (backendHasVenues === false) {
    return filterAndSortVenues(DEMO_VENUES, filters);
  }
  const { min, max } = priceRangeToBounds(filters.priceRange);
  try {
    const { data } = await http.get<Page<VenueSummary>>('/api/v1/venues', {
      timeout: 2500,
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
    if (data.items.length > 0) {
      backendHasVenues = true;
      return data.items;
    }
    if (backendHasVenues === null) {
      const checkAll = await http.get<Page<VenueSummary>>('/api/v1/venues', {
        timeout: 2500,
        params: { page: 0, size: 1 },
      });
      backendHasVenues = checkAll.data.totalElements > 0;
      if (!backendHasVenues) {
        return filterAndSortVenues(DEMO_VENUES, filters);
      }
    }
    return data.items;
  } catch (err) {
    const isUnavailable =
      err instanceof ApiError &&
      (err.kind === 'network' || err.kind === 'timeout' || (err.status !== undefined && err.status >= 500));
    if (isUnavailable) {
      backendHasVenues = false;
      return filterAndSortVenues(DEMO_VENUES, filters);
    }
    throw err;
  }
}

export async function fetchVenueDetail(venueId: string): Promise<VenueDetail> {
  if (backendHasVenues === false) {
    const found = DEMO_VENUES.find((item) => item.id === venueId);
    if (found) return found;
  }
  try {
    const { data } = await http.get<VenueDetail>(`/api/v1/venues/${venueId}`, { timeout: 2500 });
    return data;
  } catch (err) {
    if (
      err instanceof ApiError &&
      (err.kind === 'network' ||
        err.kind === 'timeout' ||
        err.status === 404 ||
        (err.status !== undefined && err.status >= 500))
    ) {
      const found = DEMO_VENUES.find((item) => item.id === venueId);
      if (found) return found;
    }
    throw err;
  }
}
