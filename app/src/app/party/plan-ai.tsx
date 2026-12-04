import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { DrinkLine } from '@/design/components/PartyBits';
import { PicksAILabel } from '@/design/components/PicksAI';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { wait } from '@/lib/ai-client';
import { CROWD_NOTE, CROWDS, parseLikes, type Crowd } from '@/lib/crowd';
import { selectHaptic, successHaptic } from '@/lib/feel';
import { money, plural } from '@/lib/format';
import { defaultTitle, PARTY_KINDS, type PartyKind } from '@/lib/party-kinds';
import { BUDGETS, favoritesFrom, normName, planParty, setPendingPlan, type Budget, type PlanLine } from '@/lib/plan-party';
import { predictDrinks } from '@/lib/predict';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';

type Plan = { lines: PlanLine[]; buyEstimate: number; drinks: number };

export default function PlanWithAI() {
  // ?party=<id> fills the list of a party that already exists.
  const { party: partyId } = useLocalSearchParams<{ party?: string }>();
  const { bar, friends, parties, profile, mutate } = useStore();
  const party = partyId ? parties.find((p) => p.id === partyId) : undefined;

  const [guests, setGuests] = useState(party?.guestCount || 12);
  const [kind, setKind] = useState<PartyKind>(party?.kind ?? 'game_night');
  const [customKind, setCustomKind] = useState(party?.kindLabel ?? '');
  const [budget, setBudget] = useState<Budget>('$200');
  const [crowd, setCrowd] = useState<Crowd | null>(party?.crowd ?? null);
  const [likesText, setLikesText] = useState((party?.likes ?? []).join(', '));
  const [coming, setComing] = useState<string[]>([]);
  const [thinking, setThinking] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);

  const appFriends = useMemo(() => friends.filter((f) => f.bar.length > 0), [friends]);
  const reset = () => setPlan(null);
  const toggleComing = (id: string) => {
    selectHaptic();
    setComing((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
    reset();
  };

  async function build() {
    setThinking(true);
    setPlan(null);
    const likes = parseLikes(likesText);
    const shelves = appFriends.filter((f) => coming.includes(f.id)).map((f) => f.bar);
    const guestFavorites = favoritesFrom(shelves);
    const [predicted] = await Promise.all([
      predictDrinks({ kind, crowd, guests, city: profile?.city ?? null, known: [...likes, ...guestFavorites.map((g) => g.name)] }),
      wait(700),
    ]);
    setPlan(planParty({ guests, kind, customKind, budget, bar, likes, guestFavorites, crowd, predicted }));
    track('party_planned_ai', { kind, crowd_set: !!crowd, app_guests: shelves.length, likes: likes.length, model: predicted.length > 0 });
    setThinking(false);
  }

  async function useList() {
    if (!plan) return;
    const likes = parseLikes(likesText);
    if (party) {
      const added = await mutate(async (db) => {
        const have = new Set((await repo.listItems(db, party.id)).map((i) => normName(i.name)));
        let n = 0;
        for (const l of plan.lines) {
          if (have.has(normName(l.name))) continue;
          await repo.addItem(db, party.id, { name: l.name, category: l.category, imageKey: l.imageKey, qty: l.qty, unit: l.unit, source: l.have ? 'from_bar' : 'needed', barItemId: l.barItemId });
          n += 1;
        }
        await repo.updateParty(db, party.id, { crowd, likes, kind, kindLabel: kind === 'other' ? customKind.trim() || null : null });
        return n;
      });
      successHaptic();
      toast(added ? `Added ${plural(added, 'drink')} to ${party.title}` : 'Those drinks are already on the list');
      router.back();
      return;
    }
    setPendingPlan({ lines: plan.lines, kind, customKind: customKind.trim() || null, crowd, likes });
    router.push({ pathname: '/party/new', params: { plan: '1', guests: String(guests), title: defaultTitle(kind, customKind) } });
  }

  const footer = plan ? (
    <Button label={party ? `Add to ${party.title}` : 'Use this list'} onPress={useList} />
  ) : (
    <Button label="Build my drink list" onPress={build} loading={thinking} />
  );

  return (
    <Screen footer={footer}>
      <BackLink label={party ? party.title : 'Parties'} />
      <View style={styles.head}>
        <PicksAILabel />
        <Text variant="title" accessibilityRole="header">
          Plan the drinks
        </Text>
        <Text variant="secondary">{"Tell Picks about the party. It starts with what your guests drink, then your bar."}</Text>
      </View>

      <SectionTitle title="Guests" />
      <View style={styles.row}>
        <Text variant="secondary" style={{ flex: 1 }}>
          Including you
        </Text>
        <Stepper value={guests} onChange={(v) => { setGuests(v); reset(); }} min={2} max={300} label="Number of guests, including you" />
      </View>

      <SectionTitle title="Kind of party" />
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Party type">
        {PARTY_KINDS.map((k) => (
          <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => { selectHaptic(); setKind(k.id); reset(); }} />
        ))}
      </View>
      {kind === 'other' ? (
        <Field label="Name the kind of party" placeholder="Housewarming" value={customKind} onChangeText={(t) => { setCustomKind(t); reset(); }} maxLength={40} />
      ) : null}

      {appFriends.length ? (
        <>
          <SectionTitle title="Guests on Drinkpicks" />
          <Text variant="caption">Tap who is coming. Their shelves shape the list.</Text>
          <View style={styles.wrap}>
            {appFriends.map((f) => (
              <Chip key={f.id} label={f.name} selected={coming.includes(f.id)} onPress={() => toggleComing(f.id)} accessibilityLabel={`${f.name} is coming`} />
            ))}
          </View>
        </>
      ) : null}

      <Field
        label="Drinks your friends like"
        placeholder="Guinness, Hennessy, Don Julio"
        value={likesText}
        onChangeText={(t) => { setLikesText(t); reset(); }}
        hint="Optional. For guests not on the app. Separate with commas."
        autoCapitalize="words"
        maxLength={300}
      />

      <SectionTitle title="The crowd" right={<Text variant="caption">Optional</Text>} />
      <Text variant="caption">{CROWD_NOTE}</Text>
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="The party crowd, optional">
        <Chip label="Not set" selected={crowd === null} onPress={() => { setCrowd(null); reset(); }} />
        {CROWDS.map((c) => (
          <Chip key={c.id} label={c.label} selected={crowd === c.id} onPress={() => { selectHaptic(); setCrowd(c.id); reset(); }} />
        ))}
      </View>

      <SectionTitle title="Budget" />
      <View style={styles.wrap}>
        {BUDGETS.map((b) => (
          <Chip key={b} label={b} selected={budget === b} onPress={() => { selectHaptic(); setBudget(b); reset(); }} />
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
                note={l.reason}
                imageKey={l.imageKey}
                category={l.imageKey ? l.category : null}
                right={
                  <View style={[styles.tag, l.have ? styles.have : styles.buy]} accessibilityLabel={l.have ? 'You have it' : 'To get'}>
                    <Text variant="caption" style={{ color: l.have ? colors.sage : colors.champagne }}>
                      {l.have ? 'Have' : 'Get'}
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
