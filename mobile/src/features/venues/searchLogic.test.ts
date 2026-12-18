import { DEMO_VENUES } from './__fixtures__/venues';
import { countActiveFilters, filterAndSortVenues } from './searchLogic';
import { DEFAULT_VENUE_FILTERS } from './types';

describe('Venue searchLogic', () => {
  it('searches by venue name, court name, and address', () => {
    const byCourt = filterAndSortVenues(DEMO_VENUES, {
      ...DEFAULT_VENUE_FILTERS,
      query: 'Sân VIP 1',
    });
    expect(byCourt).toHaveLength(1);
    expect(byCourt[0].name).toBe('Tân Bình Arena');
    expect(byCourt[0].matchedCourtNames).toEqual(['Sân VIP 1']);

    const byAddress = filterAndSortVenues(DEMO_VENUES, {
      ...DEFAULT_VENUE_FILTERS,
      query: 'Phan Xích Long',
    });
    expect(byAddress).toHaveLength(1);
    expect(byAddress[0].name).toBe('Sân Cầu Lông Phú Nhuận');
  });

  it('applies multiple filters simultaneously and counts active filters', () => {
    const filters = {
      ...DEFAULT_VENUE_FILTERS,
      maxDistanceKm: 5,
      priceRange: '100K_150K' as const,
      minRating: 4.5,
      courtType: 'INDOOR' as const,
      amenities: ['Bãi đỗ xe', 'Điều hòa'],
      availableOnly: true,
      sort: 'price_asc' as const,
    };

    expect(countActiveFilters(filters)).toBe(7);

    const results = filterAndSortVenues(DEMO_VENUES, filters);
    expect(results.map((v) => v.name)).toEqual(['Sân Cầu Lông Phú Nhuận', 'Tân Bình Arena']);
  });

  it('matches short prefix at word boundaries and supports accent-insensitive Vietnamese', () => {
    const byLetterA = filterAndSortVenues(DEMO_VENUES, {
      ...DEFAULT_VENUE_FILTERS,
      query: 'a',
    });
    expect(byLetterA.map((v) => v.name)).toContain('Tân Bình Arena');
    expect(byLetterA.map((v) => v.name)).not.toContain('Thảo Điền Badminton Pro');

    const noAccent = filterAndSortVenues(DEMO_VENUES, {
      ...DEFAULT_VENUE_FILTERS,
      query: 'tan binh',
    });
    expect(noAccent).toHaveLength(1);
    expect(noAccent[0].name).toBe('Tân Bình Arena');
  });

  it('sorts by distance and rating', () => {
    const byDistance = filterAndSortVenues(DEMO_VENUES, {
      ...DEFAULT_VENUE_FILTERS,
      sort: 'distance_asc',
    });
    expect(byDistance[0].name).toBe('Tân Bình Arena');

    const byRating = filterAndSortVenues(DEMO_VENUES, {
      ...DEFAULT_VENUE_FILTERS,
      sort: 'rating_desc',
    });
    expect(byRating[0].name).toBe('Thảo Điền Badminton Pro');
  });
});
