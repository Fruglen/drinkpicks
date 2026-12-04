import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { DrinkLine } from '@/design/components/PartyBits';
import { PicksAILabel } from '@/design/components/PicksAI';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { wait } from '@/lib/ai-client';
import { selectHaptic } from '@/lib/feel';
import { money, plural } from '@/lib/format';
import { BUDGETS, planParty, setPendingPlan, VIBES, type Budget, type PlanLine, type Vibe } from '@/lib/plan-party';
import { useStore } from '@/state/store';

export default function PlanWithAI() {
  const bar = useStore((s) => s.bar);
  const [guests, setGuests] = useState(12);
  const [vibe, setVibe] = useState<Vibe>('Game night');
  const [budget, setBudget] = useState<Budget>('$200');
  const [thinking, setThinking] = useState(false);
  const [plan, setPlan] = useState<{ lines: PlanLine[]; buyEstimate: number; drinks: number } | null>(null);

  async function build() {
    setThinking(true);
    setPlan(null);
    await wait(900);
    setPlan(planParty({ guests, vibe, budget, bar }));
    setThinking(false);
  }
  function useList() {
    if (!plan) return;
    setPendingPlan(plan.lines);
    router.push({ pathname: '/party/new', params: { plan: '1', guests: String(guests), title: vibe === 'Game night' ? 'Game Night' : vibe === 'Fancy dinner' ? 'Dinner party' : vibe === 'Birthday' ? 'Birthday' : 'Get-together' } });
  }

  const footer = plan ? <Button label="Use this list" onPress={useList} /> : <Button label="Build my drink list" onPress={build} loading={thinking} />;

  return (
    <Screen footer={footer}>
      <BackLink label="Parties" />
      <View style={styles.head}>
        <PicksAILabel />
        <Text variant="title" accessibilityRole="header">
          Plan with AI
        </Text>
        <Text variant="secondary">{"Tell me about the party. I'll build the drink list from your bar first."}</Text>
      </View>

      <SectionTitle title="Guests" />
      <View style={styles.row}>
        <Text variant="secondary" style={{ flex: 1 }}>
          Including you
        </Text>
        <Stepper value={guests} onChange={(v) => { setGuests(v); setPlan(null); }} min={2} max={150} label="Number of guests, including you" />
      </View>

      <SectionTitle title="Vibe" />
      <View style={styles.wrap}>
        {VIBES.map((v) => (
          <Chip key={v} label={v} selected={vibe === v} onPress={() => { selectHaptic(); setVibe(v); setPlan(null); }} />
        ))}
      </View>

      <SectionTitle title="Budget" />
      <View style={styles.wrap}>
        {BUDGETS.map((b) => (
          <Chip key={b} label={b} selected={budget === b} onPress={() => { selectHaptic(); setBudget(b); setPlan(null); }} />
        ))}
      </View>

      {thinking ? (
        <Card tinted>
          <View style={styles.row}>
            <ActivityIndicator color={colors.brass} />
            <Text variant="secondary">Counting pours for {plural(guests, 'guest')}…</Text>
          </View>
        </Card>
      ) : null}

      {plan ? (
        <>
          <SectionTitle title="Your drink list" right={<Text variant="caption">About {plan.drinks} drinks</Text>} />
          <View style={styles.list}>
            {plan.lines.map((l) => (
              <DrinkLine
                key={l.name}
                name={`${l.name} × ${l.qty} ${l.unit}`}
                note={l.category}
                imageKey={l.imageKey}
                category={l.imageKey ? l.category : null}
                right={
                  <View style={[styles.tag, l.have ? styles.have : styles.buy]} accessibilityLabel={l.have ? 'You have it' : 'To buy'}>
                    <Text variant="caption" style={{ color: l.have ? colors.sage : colors.champagne }}>
                      {l.have ? 'Have' : 'Buy'}
                    </Text>
                  </View>
                }
              />
            ))}
          </View>
          <Card>
            <Text variant="h3">About {money(plan.buyEstimate)} to buy</Text>
            <Text variant="caption">An estimate only. Prices are set by the store you pick. Guests can also claim a bottle to bring.</Text>
          </Card>
          <Button kind="ghost" small label="Build it again" onPress={build} />
        </>
      ) : null}

      <Text variant="caption" style={styles.center}>
        Water and a non-alcoholic option are always on the list. Please drink responsibly.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { gap: 10 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  have: { borderColor: colors.sage },
  buy: { borderColor: colors.champagne },
  center: { textAlign: 'center' },
});
