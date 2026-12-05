import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { BarItem, HandoffEntry, RestockItem, Store } from '@/data/types';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { Screen } from '@/design/components/Screen';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { successHaptic, tapHaptic } from '@/lib/feel';
import { plural, shortDate } from '@/lib/format';
import { isLow, statusText } from '@/lib/levels';
import { ID_LINE, NO_SALE_LINE, INSTACART_LIST_NOTE, needsListNote, STORE_NAME, STORES, storeUrl } from '@/lib/links';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** For items typed by hand: is it already on the shelf (and not low)? */
function alreadyHave(item: RestockItem, bar: BarItem[]): BarItem | null {
  if (item.barItemId) return null;
  const hit = bar.find((b) => norm(b.name) === norm(item.name));
  return hit && !isLow(hit.level) ? hit : null;
}

export default function Restock() {
  const { bar, restock, handoffs, mutate } = useStore();
  const [newName, setNewName] = useState('');

  async function addItem() {
    const name = newName.trim();
    if (!name) return;
    await mutate((db) => repo.addRestock(db, { name }));
    setNewName('');
    tapHaptic();
  }

  async function handOff(store: Store) {
    if (!restock.length) return;
    const items = restock.map((r) => ({ name: r.name, qty: r.qty, barItemId: r.barItemId }));
    try {
      track('reorder_tapped', { store, items: items.length });
      await Linking.openURL(storeUrl(store, items));
      await mutate((db) => repo.logHandoff(db, store, items));
      toast(needsListNote(store, items) ? INSTACART_LIST_NOTE : `Opened ${STORE_NAME[store]}`);
    } catch {
      toast(`Could not open ${STORE_NAME[store]}.`);
    }
  }

  async function received(h: HandoffEntry) {
    const n = await mutate((db) => repo.markReceived(db, h.id));
    successHaptic();
    toast(n === 1 ? 'Added to My Bar. It is full again.' : `Added to My Bar. ${n} bottles are full again.`);
  }

  return (
    <Screen inTabs>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Restock
        </Text>
        <Text variant="secondary">Make your list here. Then order it from a local store you pick.</Text>
      </View>

      <SectionTitle title="Your restock list" right={restock.length ? <Text variant="caption">{plural(restock.length, 'item')}</Text> : undefined} />
      {restock.length === 0 ? (
        <Card>
          <Text variant="body">Nothing to restock.</Text>
          <Text variant="secondary">Low and empty bottles show up here by themselves.</Text>
        </Card>
      ) : (
        <View style={styles.list}>
          {restock.map((r) => {
            const linked = r.barItemId ? bar.find((b) => b.id === r.barItemId) : null;
            const have = alreadyHave(r, bar);
            return (
              <View key={r.id} style={styles.row}>
                <Press
                  onPress={linked ? () => router.push(`/bottle/${linked.id}`) : undefined}
                  accessibilityLabel={linked ? `Open ${r.name}` : r.name}
                  style={styles.rowMain}>
                  <BottleThumb imageUri={linked?.imageUri} category={linked?.category ?? r.category} level={linked?.level ?? 1} w={40} h={54} />
                  <View style={styles.rowText}>
                    <Text variant="h3" numberOfLines={2}>
                      {r.name}
                    </Text>
                    {linked ? (
                      <Text variant="caption" style={{ color: colors.wineRose }}>
                        {statusText(linked.level, linked.packSize)}
                      </Text>
                    ) : have ? (
                      <Text variant="caption" style={{ color: colors.sage }}>
                        Already in My Bar: {statusText(have.level, have.packSize).toLowerCase()}
                      </Text>
                    ) : null}
                  </View>
                </Press>
                <View style={styles.rowSide}>
                  <Stepper value={r.qty} min={1} max={24} label={`How many ${r.name}`} onChange={(v) => mutate((db) => repo.setRestockQty(db, r.id, v))} />
                  <Press onPress={() => mutate((db) => repo.removeRestock(db, r.id))} accessibilityLabel={`Remove ${r.name} from the list`} style={styles.remove}>
                    <Icon name="close" size={18} color={colors.dust} />
                  </Press>
                </View>
              </View>
            );
          })}
        </View>
      )}
      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <Field
            placeholder="Add something, like tonic or limes"
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={addItem}
            returnKeyType="done"
            accessibilityLabel="Add an item to the restock list"
          />
        </View>
        <Button small kind="secondary" icon="plus" label="Add" onPress={addItem} disabled={!newName.trim()} />
      </View>

      <SectionTitle title="Where to buy" />
      <View style={styles.list}>
        {STORES.map((s) => (
          <Card
            key={s.id}
            onPress={restock.length ? () => handOff(s.id) : undefined}
            accessibilityLabel={`${s.name}. ${s.line}. Opens outside Drinkpicks.`}
            style={!restock.length ? styles.off : undefined}>
            <View style={styles.store}>
              <View style={styles.mono}>
                <Text style={styles.monoText}>{s.name.slice(0, 1)}</Text>
              </View>
              <View style={styles.rowText}>
                <Text variant="h3">{s.name}</Text>
                <Text variant="caption">{s.line}</Text>
              </View>
              <Icon name="chevronRight" size={18} color={colors.brass} />
            </View>
          </Card>
        ))}
      </View>
      <Text variant="caption" style={styles.center}>
        {NO_SALE_LINE} {ID_LINE}
      </Text>

      {handoffs.length ? (
        <>
          <SectionTitle title="Did it arrive?" />
          <View style={styles.list}>
            {handoffs.slice(0, 10).map((h) => (
              <Card key={h.id}>
                <Text variant="h3">
                  Opened {STORE_NAME[h.store]}, {shortDate(h.createdAt)}
                </Text>
                <Text variant="secondary">{h.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</Text>
                {h.receivedAt ? (
                  <View style={styles.got}>
                    <Icon name="check" size={16} color={colors.sage} />
                    <Text variant="caption" style={{ color: colors.sage }}>
                      Added to My Bar, {shortDate(h.receivedAt)}
                    </Text>
                  </View>
                ) : (
                  <Button small label="I got it. Add to My Bar" onPress={() => received(h)} style={{ marginTop: 10 }} />
                )}
              </Card>
            ))}
          </View>
        </>
      ) : null}

      <Text variant="caption" style={styles.center}>
        Please drink responsibly.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  rowText: { flex: 1, gap: 2 },
  rowSide: { alignItems: 'flex-end', gap: 6 },
  remove: { minWidth: 44, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mono: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxblood, alignItems: 'center', justifyContent: 'center' },
  monoText: { fontFamily: fonts.serif, fontSize: 20, color: colors.brass },
  off: { opacity: 0.5 },
  got: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  center: { textAlign: 'center' },
});
