import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { ChipRow } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { BATCH_SIZES, MAX_SERVINGS, MIN_SERVINGS, batchFor, batchSummary, clampServings, formatCups, formatOz, type BatchLine } from '@/lib/batch';
import { selectHaptic, successHaptic } from '@/lib/feel';

function Row({ l, last }: { l: BatchLine; last: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowLine]} accessible accessibilityLabel={`${l.label}: ${l.amount}${l.have ? `. Have ${l.have}` : ''}`}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodySm" style={{ textTransform: 'capitalize' }}>{l.label}</Text>
        {l.have ? <Text variant="captionSm" style={{ color: colors.mist }}>{`Have ${l.have}`}</Text> : null}
      </View>
      <Text style={styles.amount}>{l.amount}</Text>
    </View>
  );
}

export default function BatchScreen() {
  const { recipe, servings: start } = useLocalSearchParams<{ recipe: string; servings?: string }>();
  const [servings, setServings] = useState(() => clampServings(start ? Number(start) : 10));
  const b = useMemo(() => batchFor(String(recipe), servings), [recipe, servings]);
  const preset = (BATCH_SIZES as readonly number[]).includes(servings) ? String(servings) : '';

  if (!b) {
    return (
      <Screen>
        <BackLink label="Back" />
        <EmptyShelf icon="glass" title="No batch for this drink yet" body="Pick another drink from What can I make?" />
      </Screen>
    );
  }

  const copy = async () => {
    const lines = [
      `${b.recipe.name} for ${b.servings}`,
      ...b.pitcher.map((l) => `• ${l.amount} ${l.label}`),
      ...(b.dilutionOz ? [`• ${formatOz(b.dilutionOz)} cold water`] : []),
      ...(b.atServing.length ? ['When serving, top each glass with:', ...b.atServing.map((l) => `• ${l.label} (${l.amount} in all)`)] : []),
      'Please drink responsibly.',
    ];
    await Clipboard.setStringAsync(lines.join('\n'));
    successHaptic();
    toast('Copied the batch');
  };

  return (
    <Screen footer={<Button icon="copy" kind="secondary" label="Copy the batch" onPress={copy} />}>
      <BackLink label="What can I make?" />
      <View style={styles.head}>
        <Text variant="overline">Make a batch</Text>
        <Text variant="title" accessibilityRole="header">{b.recipe.name}</Text>
        <Text variant="secondary">{`${b.recipe.glass} glass. Mix ahead in a pitcher, then pour over ice.`}</Text>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="How many drinks" />
        <ChipRow options={BATCH_SIZES.map(String) as string[]} value={preset} onChange={(v) => { selectHaptic(); setServings(Number(v)); }} labels={Object.fromEntries(BATCH_SIZES.map((n) => [String(n), `${n} drinks`]))} />
        <Stepper value={servings} onChange={(v) => setServings(clampServings(v))} min={MIN_SERVINGS} max={MAX_SERVINGS} label="Drinks" suffix={servings === 1 ? 'drink' : 'drinks'} />
      </View>

      <Animated.View layout={LinearTransition.duration(220)} style={{ gap: 10 }} accessible={false}>
        <SectionTitle title="In the pitcher" />
        <Card>
          {b.pitcher.map((l, i) => (
            <Row key={l.key} l={l} last={i === b.pitcher.length - 1 && !b.dilutionOz} />
          ))}
          {b.dilutionOz ? (
            <View style={styles.row} accessible accessibilityLabel={`Cold water: ${formatOz(b.dilutionOz)}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodySm">Cold water</Text>
                <Text variant="captionSm" style={{ color: colors.mist }}>Takes the place of shaking each drink</Text>
              </View>
              <Text style={styles.amount}>{[formatOz(b.dilutionOz), formatCups(b.dilutionOz)].filter(Boolean).join(' · ')}</Text>
            </View>
          ) : null}
        </Card>
        <Text variant="caption">{`About ${[formatOz(b.pitcherOz), formatCups(b.pitcherOz)].filter(Boolean).join(', ')} in all. Chill it for an hour before guests arrive.`}</Text>

        {b.atServing.length ? (
          <>
            <SectionTitle title="Top each glass when serving" />
            <Card>
              {b.atServing.map((l, i) => (
                <Row key={l.key} l={l} last={i === b.atServing.length - 1} />
              ))}
            </Card>
            <Text variant="caption">Add the fizzy part last, so it stays bubbly.</Text>
          </>
        ) : null}
      </Animated.View>

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }} accessibilityLabel={batchSummary(b)}>
        Standard bar measures. Please drink responsibly and plan rides home.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  amount: { fontFamily: fonts.semibold, fontSize: 15, color: colors.champagne, textAlign: 'right' },
});
