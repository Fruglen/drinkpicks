import { Text as RNText, TextProps } from 'react-native';
import { MAX_FONT_SCALE, type as typeScale } from '../typography';

type Variant = keyof typeof typeScale;

export function Text({ variant = 'body', style, maxFontSizeMultiplier = MAX_FONT_SCALE, ...rest }: TextProps & { variant?: Variant }) {
  return <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} style={[typeScale[variant], style]} {...rest} />;
}
