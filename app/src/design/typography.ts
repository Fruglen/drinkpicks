import { TextStyle } from 'react-native';
import { colors } from './tokens';

export const fonts = {
  serif: 'DMSerifDisplay_400Regular',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const type = {
  hero: { fontFamily: fonts.serif, fontSize: 46, lineHeight: 48, color: colors.cream },
  title: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 37, color: colors.cream },
  bottleName: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 32, color: colors.cream },
  h2: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.cream },
  h3: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21, color: colors.cream },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.cream },
  bodySm: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.cream },
  secondary: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.mist },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18, color: colors.mist },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.dust },
  captionSm: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.dust },
  overline: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, color: colors.dust, textTransform: 'uppercase' },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

// Cap Dynamic Type so layouts stay intact while supporting at least XL.
export const MAX_FONT_SCALE = 1.4;
