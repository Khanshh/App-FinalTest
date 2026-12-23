import { MD3DarkTheme, MD3LightTheme, useTheme, type MD3Theme } from 'react-native-paper';

export type ThemeMode = 'light' | 'dark';

export const designColors = {
  light: {
    background: '#F5F8F5', surface: '#E8F0EC', raised: '#FFFFFF',
    ink: '#10251F', muted: '#435C53', faint: '#51675F', line: '#C9D9D1',
    accent: '#005C49', accentSoft: '#D1F4E6', onAccent: '#FFFFFF',
    danger: '#AD2336', warning: '#875400', onDanger: '#FFFFFF',
  },
  dark: {
    background: '#0B1614', surface: '#203730', raised: '#142520',
    ink: '#EFF9F6', muted: '#BED2C9', faint: '#A6BFB4', line: '#39574D',
    accent: '#6DE9C0', accentSoft: '#134738', onAccent: '#07241D',
    danger: '#FFA9AE', warning: '#FFCF7E', onDanger: '#4F0813',
  },
};

export const court = { deep: '#033E34', white: '#F5FFFA', mint: '#6DE9C0', line: '#B8F6DC' };
export const courtMint = court.mint;
export const fontFamily = {
  brand: 'Anton',
  editorial: 'VietnamBold',
  regular: 'VietnamRegular',
  medium: 'VietnamMedium',
  semibold: 'VietnamBold',
};

export const pageHeading = {
  fontFamily: fontFamily.semibold, fontSize: 30, lineHeight: 40, letterSpacing: -0.9,
};
export const detailHeading = {
  fontFamily: fontFamily.semibold, fontSize: 23, lineHeight: 32, letterSpacing: -0.5,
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
    roundness: 4,
    colors: {
      ...base.colors,
      error: colors.danger,
      onError: colors.onDanger,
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
  body: 16,
  label: 14,
  heading: 16,
  emphasis: 18,
  title: 25,
} as const;

export const radius = { small: 8, tile: 16, control: 14, photo: 16 } as const;
export const iconSize = { small: 18, regular: 22 } as const;
export const touchTarget = 48;
