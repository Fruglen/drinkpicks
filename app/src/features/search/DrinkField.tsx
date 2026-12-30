import { StyleSheet, View, type TextInputProps } from 'react-native';
import { Button } from '@/design/components/Button';
import { Field } from '@/design/components/Field';
import type { IconName } from '@/design/components/Icon';
import { ResultRow } from './ResultRow';
import { SearchBox } from './SearchBox';
import { useDrinkSuggestions } from './useDrinkSuggestions';

type Props = Pick<TextInputProps, 'placeholder' | 'returnKeyType' | 'accessibilityLabel'> & {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Adds this drink: a tapped suggestion (with its kind), or the text as typed. */
  onAdd: (name: string, category?: string) => void;
  button?: { label: string; icon?: IconName };
};

/** A box to add a drink by name. Bottles show under it while you type, and one tap adds one. */
export function DrinkField({ label, value, onChangeText, onAdd, button, ...input }: Props) {
  const rows = useDrinkSuggestions(value, { limit: 5 });
  const typed = value.trim();
  const add = () => typed && onAdd(typed);
  return (
    <SearchBox list={typed && rows.length ? rows.map((r) => <ResultRow key={r.key} name={r.name} kind={r.category} image={r.image} adds onPress={() => onAdd(r.name, r.category)} />) : null}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Field label={label} value={value} onChangeText={onChangeText} onSubmitEditing={add} maxLength={80} autoCorrect={false} clearButtonMode="while-editing" {...input} />
        </View>
        {button ? <Button small kind="secondary" icon={button.icon} label={button.label} onPress={add} disabled={!typed} /> : null}
      </View>
    </SearchBox>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 10 } });
