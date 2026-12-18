import type { PriceRangeKey, VenueSearchFilters, VenueSummary } from './types';

export function normalizeVietnamese(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function matchesQuery(text: string, normalizedQuery: string): boolean {
  const norm = normalizeVietnamese(text);
  if (!normalizedQuery) return true;
  // Với từ khóa ngắn 1-2 ký tự (vd: "a"), chỉ khớp theo đầu từ để tránh dính chữ giữa địa chỉ
  if (normalizedQuery.length <= 2) {
    const words = norm.split(/[\s,.-]+/).filter(Boolean);
    return words.some((word) => word.startsWith(normalizedQuery));
  }
  return norm.includes(normalizedQuery);
}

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
  if (typeof amount === 'string' && /^-?(0|[1-9]\d*)$/.test(amount)) {
    return `${amount.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
  }
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num)) return `${amount}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}

function relevanceScore(venue: VenueSummary, normalizedQuery: string): number {
  if (!normalizedQuery) return 0;
  let score = 0;
  const name = normalizeVietnamese(venue.name);
  const addr = normalizeVietnamese(venue.address);
  const courtNames = (venue.courts ?? []).map((c) => normalizeVietnamese(c.name));

  if (name === normalizedQuery) score += 120;
  else if (name.startsWith(normalizedQuery)) score += 90;
  else if (name.split(/\s+/).some((w) => w.startsWith(normalizedQuery))) score += 70;
  else if (name.includes(normalizedQuery)) score += 50;

  if (courtNames.some((c) => matchesQuery(c, normalizedQuery))) score += 45;
  if (matchesQuery(addr, normalizedQuery)) score += 25;
  return score;
}

export function filterAndSortVenues<T extends VenueSummary>(
  venues: T[],
  filters: VenueSearchFilters,
): T[] {
  const query = normalizeVietnamese(filters.query);
  const { min: minPrice, max: maxPrice } = priceRangeToBounds(filters.priceRange);
  const reqAmenities = filters.amenities.map((a) => normalizeVietnamese(a));

  const matched = venues
    .filter((venue) => {
      const courtNames = (venue.courts ?? []).map((c) => c.name);
      if (query) {
        const textMatch =
          matchesQuery(venue.name, query) ||
          matchesQuery(venue.address, query) ||
          courtNames.some((c) => matchesQuery(c, query));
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
        const venueAmenities = new Set(venue.amenities.map((a) => normalizeVietnamese(a)));
        if (!reqAmenities.every((req) => venueAmenities.has(req))) return false;
      }

      if (filters.availableOnly && venue.availableSlotsToday <= 0) {
        return false;
      }

      return true;
    })
    .map((venue) => {
      const matchedCourts = query
        ? (venue.courts ?? []).map((c) => c.name).filter((name) => matchesQuery(name, query))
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
