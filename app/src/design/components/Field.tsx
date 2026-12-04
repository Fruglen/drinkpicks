import { Ref } from 'react';
import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { colors } from '../tokens';
import { fonts, MAX_FONT_SCALE } from '../typography';
import { Text } from './Text';

type Props = TextInputProps & { label?: string; hint?: string; inputRef?: Ref<TextInput> };

export function Field({ label, hint, style, inputRef, ...rest }: Props) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text variant="label">{label}</Text> : null}
      <TextInput
        ref={inputRef as never}
        accessibilityLabel={label}
        placeholderTextColor={colors.dust}
        selectionColor={colors.brass}
        keyboardAppearance="dark"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.input, style]}
        {...rest}
      />
      {hint ? <Text variant="caption">{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.cream,
    fontFamily: fonts.regular, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12,
  },
});
