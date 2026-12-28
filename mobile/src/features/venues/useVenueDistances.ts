import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { locationModule, locationPermission } from '@/lib/location';
import type { VenueSearchFilters, VenueSummary } from './types';

type Point = { latitude: number; longitude: number };
const radians = Math.PI / 180;

export function distanceKm(a: Point, b: Point) {
  const lat = Math.sin((b.latitude - a.latitude) * radians / 2);
  const lon = Math.sin((b.longitude - a.longitude) * radians / 2);
  const h = lat * lat + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * lon * lon;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

async function currentPosition() {
  const location = locationModule();
  if (await locationPermission(true) !== 'granted') throw new Error('permission');
  if (!await location.hasServicesEnabledAsync()) throw new Error('services');
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const fix = await Promise.race([
      location.getCurrentPositionAsync({ accuracy: location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('timeout')), 15000);
      }),
    ]);
    return { latitude: fix.coords.latitude, longitude: fix.coords.longitude };
  } finally {
    clearTimeout(timeout);
  }
}

const subscribe = (notify: () => void) => focusManager.subscribe(notify);
const foreground = () => focusManager.isFocused();

export function useVenueDistances(venues: VenueSummary[] | undefined, filters: VenueSearchFilters) {
  const nearest = filters.sort === 'distance_asc';
  const radius = filters.maxDistanceKm;
  const enabled = nearest || radius !== null;
  const focused = useIsFocused();
  const active = useSyncExternalStore(subscribe, foreground) && focused && enabled;
  const client = useQueryClient();
  const origin = useQuery({
    queryKey: ['venue-search-position'],
    queryFn: currentPosition,
    enabled: active,
    retry: false,
    gcTime: 0,
  });
  const [points, setPoints] = useState(new Map<string, Point | null>());

  // Ask the platform geocoder for one public address at a time and show matches as they arrive.
  // Only successful address lookups are reused. Never send the user's coordinates to the API.
  useEffect(() => {
    if (!active || !origin.isSuccess || !venues) return;
    let cancelled = false;
    async function resolve(addresses: Set<string>) {
      for (const address of addresses) {
        if (cancelled) return;
        const point = address ? await client.fetchQuery({
          queryKey: ['court-address', address],
          staleTime: Infinity,
          queryFn: async () => {
            const [result] = await locationModule().geocodeAsync(address);
            if (!result) throw new Error('unknown address');
            return result;
          },
        }).catch(() => null) : null;
        if (!cancelled) setPoints(previous =>
          previous.get(address) === point ? previous : new Map(previous).set(address, point));
      }
    }
    void resolve(new Set(venues.map(venue => venue.address.trim())));
    return () => { cancelled = true; };
  }, [active, client, origin.isSuccess, origin.dataUpdatedAt, venues]);

  const rows = venues ?? [];
  if (!enabled) return { items: rows, pending: false, missing: 0 };
  let missing = 0;
  let processed = 0;
  const items: VenueSummary[] = [];
  if (origin.isSuccess) {
    for (const venue of rows) {
      const point = points.get(venue.address.trim());
      if (point === undefined) continue;
      processed++;
      if (!point) {
        missing++;
        if (radius === null) items.push({ ...venue, distanceKm: Infinity });
        continue;
      }
      const km = distanceKm(origin.data, point);
      if (radius === null || km <= radius) items.push({ ...venue, distanceKm: km });
    }
    if (nearest) items.sort((a, b) => a.distanceKm - b.distanceKm);
  }
  return {
    items, missing,
    pending: !origin.isError && processed < rows.length,
    error: origin.error?.message,
    retry: origin.refetch,
  };
}
