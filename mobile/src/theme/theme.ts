import { MD3DarkTheme, MD3LightTheme, useTheme, type MD3Theme } from 'react-native-paper';

export type ThemeMode = 'light' | 'dark';

export const designColors = {
  light: {
    background: '#FBF6EC', surface: '#F0E9DC', raised: '#FFFCF5',
    ink: '#172C25', muted: '#5C5A50', faint: '#706857', line: '#D9D0BF',
    accent: '#AF3C15', accentSoft: '#FBE2CE', onAccent: '#FFFDF7',
  },
  dark: {
    background: '#101C19', surface: '#1C2B26', raised: '#243730',
    ink: '#FFF6E6', muted: '#D0C9BB', faint: '#B4B5A7', line: '#40524B',
    accent: '#FFAA79', accentSoft: '#502D20', onAccent: '#281409',
  },
};

export const apricot = '#FFD29D';
export const fontFamily = {
  brand: 'Anton',
  editorial: 'LoraItalic',
  regular: 'JakartaRegular',
  medium: 'JakartaMedium',
  semibold: 'JakartaBold',
};

export const pageHeading = {
  fontFamily: fontFamily.editorial, fontSize: 35, lineHeight: 46, letterSpacing: -0.8,
};
export const detailHeading = {
  fontFamily: fontFamily.editorial, fontSize: 24, lineHeight: 32, letterSpacing: -0.45,
};

const fonts = Object.fromEntries(Object.entries(MD3LightTheme.fonts).map(([name, style]) => [
  name,
  {
    ...style,
    fontFamily: /^(headline|title|display|labelLarge)/.test(name)
      ? fontFamily.semibold
      : style.fontWeight === '500' ? fontFamily.medium : fontFamily.regular,
    letterSpacing: name.startsWith('headline') ? -0.6 : 0,
    fontWeight: 'normal',
  },
])) as MD3Theme['fonts'];

function createTheme(base: MD3Theme, colors: typeof designColors.light): MD3Theme {
  return {
    ...base,
    fonts,
    roundness: 3,
    colors: {
      ...base.colors,
      primary: colors.accent,
      onPrimary: colors.onAccent,
      primaryContainer: colors.accentSoft,
      onPrimaryContainer: colors.ink,
      secondary: colors.muted,
      onSecondary: colors.background,
      secondaryContainer: colors.accentSoft,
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
  caption: 12,
  body: 14,
  label: 14,
  heading: 16,
  emphasis: 18,
  title: 25,
} as const;

export const radius = { small: 6, tile: 10, control: 10, photo: 10 } as const;
export const iconSize = { small: 15, regular: 18 } as const;
export const touchTarget = 48;
