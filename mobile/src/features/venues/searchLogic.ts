import type { PriceRangeKey, VenueSearchFilters, VenueSummary } from './types';

export function priceRangeToBounds(range: PriceRangeKey): { min?: number; max?: number } {
  if (range === 'UNDER_100K') return { max: 100_000 };
  if (range === '100K_150K') return { min: 100_000, max: 150_000 };
  if (range === 'OVER_150K') return { min: 150_000 };
  return {};
}

export function countActiveFilters(filters: VenueSearchFilters): number {
  let count = 0;
  if (filters.maxDistanceKm !== null) count += 1;
  if (filters.priceRange !== 'ALL') count += 1;
  if (filters.minRating !== null) count += 1;
  if (filters.courtType !== null) count += 1;
  if (filters.amenities.length > 0) count += filters.amenities.length;
  if (filters.availableOnly) count += 1;
  return count;
}

export function formatVnd(amount: string | number): string {
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num)) return `${amount}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}

function relevanceScore(venue: VenueSummary, query: string): number {
  if (!query) return 0;
  let score = 0;
  const name = venue.name.toLowerCase();
  const addr = venue.address.toLowerCase();
  const courtNames = (venue.courts ?? []).map((c) => c.name.toLowerCase());

  if (name === query) score += 100;
  else if (name.startsWith(query)) score += 70;
  else if (name.includes(query)) score += 50;

  if (courtNames.some((c) => c.includes(query))) score += 40;
  if (addr.includes(query)) score += 30;
  return score;
}

export function filterAndSortVenues<T extends VenueSummary>(
  venues: T[],
  filters: VenueSearchFilters,
): T[] {
  const query = filters.query.trim().toLowerCase();
  const { min: minPrice, max: maxPrice } = priceRangeToBounds(filters.priceRange);
  const reqAmenities = filters.amenities.map((a) => a.toLowerCase());

  const matched = venues
    .filter((venue) => {
      const courtNames = (venue.courts ?? []).map((c) => c.name);
      if (query) {
        const textMatch =
          venue.name.toLowerCase().includes(query) ||
          venue.address.toLowerCase().includes(query) ||
          courtNames.some((c) => c.toLowerCase().includes(query));
        if (!textMatch) return false;
      }

      if (filters.maxDistanceKm !== null && venue.distanceKm > filters.maxDistanceKm) {
        return false;
      }

      const venueMin = Number(venue.minPriceVnd);
      const venueMax = Number(venue.maxPriceVnd);
      if (minPrice !== undefined && venueMax < minPrice) return false;
      if (maxPrice !== undefined && venueMin > maxPrice) return false;

      if (filters.minRating !== null && venue.rating < filters.minRating) {
        return false;
      }

      if (filters.courtType !== null && venue.courtType !== filters.courtType) {
        return false;
      }

      if (reqAmenities.length > 0) {
        const venueAmenities = new Set(venue.amenities.map((a) => a.toLowerCase()));
        if (!reqAmenities.every((req) => venueAmenities.has(req))) return false;
      }

      if (filters.availableOnly && venue.availableSlotsToday <= 0) {
        return false;
      }

      return true;
    })
    .map((venue) => {
      const matchedCourts = query
        ? (venue.courts ?? [])
            .map((c) => c.name)
            .filter((name) => name.toLowerCase().includes(query))
        : [];
      return { ...venue, matchedCourtNames: matchedCourts };
    });

  return matched.sort((a, b) => {
    if (filters.sort === 'price_asc') {
      return Number(a.minPriceVnd) - Number(b.minPriceVnd) || a.name.localeCompare(b.name);
    }
    if (filters.sort === 'rating_desc') {
      return b.rating - a.rating || b.reviewCount - a.reviewCount;
    }
    if (filters.sort === 'distance_asc') {
      return a.distanceKm - b.distanceKm || a.name.localeCompare(b.name);
    }
    return (
      relevanceScore(b, query) - relevanceScore(a, query) ||
      b.rating - a.rating ||
      a.distanceKm - b.distanceKm
    );
  });
}
