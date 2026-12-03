import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export type ThemeMode = 'light' | 'dark';

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 4,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#176B50',
    onPrimary: '#FFFFFF',
    primaryContainer: '#D9F2E5',
    onPrimaryContainer: '#103C2D',
    secondary: '#52675C',
    secondaryContainer: '#E4EEE7',
    onSecondaryContainer: '#263D30',
    background: '#F6F8F5',
    onBackground: '#1B2821',
    surface: '#FFFFFF',
    onSurface: '#1B2821',
    surfaceVariant: '#E9EEE8',
    onSurfaceVariant: '#526159',
    outline: '#77877D',
    outlineVariant: '#D9E1D9',
    error: '#C62828',
    errorContainer: '#FDECEC',
    onErrorContainer: '#8E1B1B',
  },
};

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  roundness: 4,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#35B386',
    onPrimary: '#06261B',
    primaryContainer: '#124634',
    onPrimaryContainer: '#C8F2E0',
    secondary: '#8DA699',
    secondaryContainer: '#1E2D26',
    onSecondaryContainer: '#D2E5DB',
    background: '#101714',
    onBackground: '#E9F0EC',
    surface: '#18221D',
    onSurface: '#E9F0EC',
    surfaceVariant: '#223029',
    onSurfaceVariant: '#A9BAB0',
    outline: '#56685E',
    outlineVariant: '#2C3C34',
    error: '#EF5350',
    errorContainer: '#3B1919',
    onErrorContainer: '#FFDAD6',
  },
};

export const theme = lightTheme;

export function getAppTheme(mode: ThemeMode): MD3Theme {
  return mode === 'dark' ? darkTheme : lightTheme;
}

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
