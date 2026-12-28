// Older development builds may not have ExpoLocation linked yet.
export function locationModule(): typeof import('expo-location') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-location');
}

export async function locationPermission(request = false) {
  const location = locationModule();
  const permission = request
    ? await location.requestForegroundPermissionsAsync()
    : await location.getForegroundPermissionsAsync();
  return permission.status;
}
