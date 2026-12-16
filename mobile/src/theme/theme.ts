import { MD3DarkTheme, MD3LightTheme, useTheme, type MD3Theme } from 'react-native-paper';

export type ThemeMode = 'light' | 'dark';

// The shared light and dark variables in pendev/untitled.pen.
export const designColors = {
  light: {
    background: '#FFFFFF', surface: '#F5F7F6', raised: '#FFFFFF',
    ink: '#0E1613', muted: '#6D7A75', faint: '#9DA9A4', line: '#E7EBE9',
    accent: '#0E7A5A', accentSoft: '#E9F5F0', onAccent: '#FFFFFF',
  },
  dark: {
    background: '#0D1211', surface: '#171E1B', raised: '#1E2723',
    ink: '#F3F6F4', muted: '#96A39E', faint: '#6C7873', line: '#252E2A',
    accent: '#3ED9A2', accentSoft: '#12352A', onAccent: '#06110D',
  },
};

export const lime = '#D7F26B';
export const fontFamily = {
  regular: 'BeVietnamRegular',
  medium: 'BeVietnamMedium',
  semibold: 'BeVietnamSemiBold',
};

const fonts = Object.fromEntries(Object.entries(MD3LightTheme.fonts).map(([name, style]) => [
  name,
  {
    ...style,
    fontFamily: style.fontWeight === '500' ? fontFamily.medium : fontFamily.regular,
    fontWeight: 'normal',
  },
])) as MD3Theme['fonts'];

function createTheme(base: MD3Theme, colors: typeof designColors.light): MD3Theme {
  return {
    ...base,
    fonts,
    roundness: 4,
    colors: {
      ...base.colors,
      primary: colors.accent,
      onPrimary: colors.onAccent,
      primaryContainer: colors.accentSoft,
      onPrimaryContainer: colors.ink,
      secondary: colors.muted,
      onSecondary: colors.background,
      secondaryContainer: colors.surface,
      onSecondaryContainer: colors.ink,
      background: colors.background,
      onBackground: colors.ink,
      surface: colors.raised,
      onSurface: colors.ink,
      surfaceVariant: colors.surface,
      onSurfaceVariant: colors.muted,
      outline: colors.muted,
      outlineVariant: colors.line,
      elevation: {
        ...base.colors.elevation,
        level1: colors.surface,
        level2: colors.raised,
        level3: colors.raised,
        level4: colors.raised,
        level5: colors.raised,
      },
    },
  };
}

export const lightTheme = createTheme(MD3LightTheme, designColors.light);
export const darkTheme = createTheme(MD3DarkTheme, designColors.dark);
export const theme = lightTheme;

export function getAppTheme(mode: ThemeMode): MD3Theme {
  return mode === 'dark' ? darkTheme : lightTheme;
}

export function useDesignColors() {
  return useTheme().dark ? designColors.dark : designColors.light;
}

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const fontSize = {
  caption: 11,
  body: 12,
  label: 13,
  heading: 15,
  emphasis: 18,
  title: 23,
} as const;

export const radius = { small: 8, tile: 12, control: 14, photo: 18 } as const;
export const iconSize = { small: 15, regular: 18 } as const;
export const touchTarget = 48;
