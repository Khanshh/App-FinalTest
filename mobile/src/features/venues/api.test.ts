import { http } from '@/lib/http';
import { searchVenues } from './api';
import { DEFAULT_VENUE_FILTERS } from './types';

afterEach(() => { jest.restoreAllMocks(); });

it('loads all matching pages before computing local distance, but limits the home carousel', async () => {
  const first = { data: { items: [{ id: 'first' }], page: 0, size: 1, totalElements: 2 } };
  const get = jest.spyOn(http, 'get')
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce({ data: { ...first.data, page: 1, items: [{ id: 'second' }] } })
    .mockResolvedValueOnce(first);
  const filters = { ...DEFAULT_VENUE_FILTERS, query: 'Cầu Giấy' };
  expect(await searchVenues(filters)).toEqual([{ id: 'first' }, { id: 'second' }]);
  expect(get.mock.calls[1][1]?.params).toMatchObject({ page: 1, q: 'Cầu Giấy' });
  expect(await searchVenues(DEFAULT_VENUE_FILTERS, 8)).toEqual([{ id: 'first' }]);
  expect(get).toHaveBeenCalledTimes(3);
});
