import { ApiError, http } from '@/lib/http';
import type { Page } from '@/lib/apiTypes';
import { DEMO_VENUES } from './mockData';
import { filterAndSortVenues, priceRangeToBounds } from './searchLogic';
import type { VenueDetail, VenueSearchFilters, VenueSummary } from './types';

let backendHasVenues = false;

export async function searchVenues(filters: VenueSearchFilters): Promise<VenueSummary[]> {
  const { min, max } = priceRangeToBounds(filters.priceRange);
  try {
    const { data } = await http.get<Page<VenueSummary>>('/venues', {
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
    if (!backendHasVenues) {
      const checkAll = await http.get<Page<VenueSummary>>('/venues', {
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

export async function fetchVenueDetail(venueId: string, signal?: AbortSignal): Promise<VenueDetail> {
  const demo = DEMO_VENUES.find((item) => item.id === venueId);
  if (demo) return demo;

  const { data } = await http.get<VenueDetail>(`/venues/${encodeURIComponent(venueId)}`, {
    timeout: 2500,
    signal,
  });
  return data;
}
