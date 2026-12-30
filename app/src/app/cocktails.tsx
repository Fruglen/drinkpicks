import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { ChipRow } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { PicksAILabel } from '@/design/components/PicksAI';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { askPicks, wait } from '@/lib/ai-client';
import { canBatch } from '@/lib/batch';
import { askBarDemo, FILTER_LABELS, FILTERS, restockName, statusLine, tipFor, whatCanIMake, type Filter, type Match } from '@/lib/cocktails';
import { selectHaptic, tapHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { swapFor, swapLine } from '@/lib/swaps';
import { useStore } from '@/state/store';

export default function WhatCanIMake() {
  const { bar, restock, mutate } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const usable = bar.filter((b) => b.level > 0);
  const list = whatCanIMake(bar, filter);
  const tip = tipFor(bar);
  const onList = new Set(restock.map((r) => r.name.toLowerCase()));

  async function ask() {
    const q = question.trim();
    if (!q) return;
    Keyboard.dismiss();
    setAsking(true);
    setAnswer('');
    const live = await askPicks(q, bar);
    if ('answer' in live) setAnswer(live.answer);
    else if (!live.fallback) setAnswer(live.error);
    else {
      // Demo mode, offline or not set up: answer from the phone's own recipe list.
      await wait(500);
      setAnswer(askBarDemo(q, bar));
    }
    setAsking(false);
  }
  async function addMissing(m: Match) {
    const x = m.missing[0];
    const name = restockName(x);
    await mutate((db) => repo.addRestock(db, { name, barItemId: x.emptyBottle?.id ?? null, category: x.emptyBottle?.category ?? null }));
    tapHaptic();
    toast(`${name} is on your restock list`);
  }

  return (
    <Screen>
      <BackLink label="My Bar" />
      <View style={styles.head}>
        <PicksAILabel />
        <Text variant="title" accessibilityRole="header">
          What can I make?
        </Text>
        <Text variant="secondary">{usable.length ? `Picked from the ${plural(usable.length, 'bottle')} in your bar.` : 'Add bottles to see cocktails. Mocktails work with what is in the kitchen.'}</Text>
      </View>

      <View style={styles.askRow}>
        <View style={{ flex: 1 }}>
          <Field placeholder="Ask your bar, like “something with tequila”" value={question} onChangeText={setQuestion} onSubmitEditing={ask} returnKeyType="send" accessibilityLabel="Ask what you can make with your bar" />
        </View>
        <Button small kind="secondary" icon="sparkle" label="Ask" onPress={ask} disabled={!question.trim()} loading={asking} />
      </View>
      {asking ? (
        <View style={styles.row}>
          <ActivityIndicator color={colors.brass} />
          <Text variant="caption">Looking at your bar…</Text>
        </View>
      ) : answer ? (
        <Card tinted>
          <PicksAILabel />
          <Text variant="body" style={{ marginTop: 6 }}>
            {answer}
          </Text>
        </Card>
      ) : tip ? (
        <Card tinted>
          <PicksAILabel />
          <Text variant="body" style={{ marginTop: 6 }}>
            {tip.text}
          </Text>
        </Card>
      ) : null}

      <ChipRow options={FILTERS} value={filter} onChange={(f) => { selectHaptic(); setFilter(f); setOpen(null); }} labels={FILTER_LABELS} />

      {list.length === 0 ? (
        filter === 'all' && !usable.length ? (
          <EmptyShelf icon="glass" title="No bottles to mix yet" body="Add a bottle, or try the No alcohol filter." action="Show mocktails" onAction={() => setFilter('noAlcohol')} />
        ) : (
          <Card>
            <Text variant="body">Nothing here yet.</Text>
            <Text variant="secondary">{filter === 'ready' ? 'Try Need 1 thing.' : 'Try another filter.'}</Text>
          </Card>
        )
      ) : (
        <View style={styles.list}>
          {list.map((m) => {
            const ready = m.missing.length === 0;
            const expanded = open === m.recipe.id;
            const need = m.missing.length === 1 ? m.missing[0] : null;
            const listed = need ? onList.has(restockName(need).toLowerCase()) : false;
            const swap = need ? swapFor(need, usable) : null;
            return (
              <View key={m.recipe.id} style={styles.card}>
                <Press
                  onPress={() => setOpen(expanded ? null : m.recipe.id)}
                  accessibilityLabel={`${m.recipe.name}. ${m.recipe.minutes} minutes. ${statusLine(m)}.${swap ? ` ${swapLine(swap)}` : ''}`}
                  accessibilityHint={expanded ? 'Hides the steps' : 'Shows the steps'}
                  accessibilityState={{ expanded }}
                  style={styles.cardMain}>
                  <View style={styles.titleRow}>
                    <Text variant="h3" style={{ flex: 1 }}>
                      {m.recipe.name}
                    </Text>
                    <View style={styles.time}>
                      <Icon name="clock" size={14} color={colors.dust} />
                      <Text variant="caption">{m.recipe.minutes} min</Text>
                    </View>
                  </View>
                  <Text variant="caption" numberOfLines={expanded ? undefined : 1}>
                    {m.uses.join(' · ')}
                  </Text>
                  <Text variant="label" style={{ color: ready ? colors.sage : colors.wineRose }}>
                    {statusLine(m)}
                  </Text>
                  {swap ? (
                    <Text variant="caption" style={{ color: colors.sage }}>
                      {swapLine(swap)}
                    </Text>
                  ) : null}
                  {expanded ? (
                    <Text variant="secondary" style={{ marginTop: 4 }}>
                      {m.recipe.glass} glass. {m.recipe.steps}
                    </Text>
                  ) : null}
                </Press>
                {expanded && canBatch(m.recipe.id) ? (
                  <Button
                    small
                    kind="ghost"
                    icon="friends"
                    label="Make a batch for a group"
                    onPress={() => router.push({ pathname: '/batch', params: { recipe: m.recipe.id } })}
                    style={{ alignSelf: 'flex-start' }}
                  />
                ) : null}
                {need ? (
                  <Button
                    small
                    kind={listed ? 'primary' : 'secondary'}
                    disabled={listed}
                    label={listed ? 'On your restock list' : need.emptyBottle ? `Restock ${need.emptyBottle.name}` : `Add ${need.label} to restock list`}
                    onPress={() => addMissing(m)}
                    style={{ alignSelf: 'flex-start' }}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      <Text variant="caption" style={styles.center}>
        Please drink responsibly. Plan a ride home.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  list: { gap: 10 },
  card: { padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, gap: 10 },
  cardMain: { gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  center: { textAlign: 'center' },
});
