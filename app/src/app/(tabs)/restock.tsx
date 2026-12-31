import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { BarItem, RestockItem } from '@/data/types';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { Screen } from '@/design/components/Screen';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { DrinkField } from '@/features/search/DrinkField';
import { successHaptic, tapHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { isLow, statusText } from '@/lib/levels';
import { FindAtStoreSheet } from '@/features/store/FindAtStoreSheet';
import { FIND_AT_A_STORE } from '@/lib/findAtStore';
import { instacartListReady, openInstacartList } from '@/lib/instacart';
import { ID_LINE, NO_SALE_LINE } from '@/lib/links';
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
  const { bar, restock, mutate } = useStore();
  const [newName, setNewName] = useState('');
  // The whole list on Instacart: hidden until Instacart gives Drinkpicks a key.
  const [listReady, setListReady] = useState(false);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    let live = true;
    void instacartListReady().then((r) => {
      if (live) setListReady(r);
    });
    return () => {
      live = false;
    };
  }, []);
  const [finding, setFinding] = useState<string | null>(null);
  const wholeList = async () => {
    setOpening(true);
    const ok = await openInstacartList(restock);
    setOpening(false);
    if (!ok) toast("Instacart didn't open. Try again.", 'warn');
  };

  async function addItem(name: string, category?: string) {
    await mutate((db) => repo.addRestock(db, { name, category }));
    setNewName('');
    tapHaptic();
  }

  async function got(r: RestockItem) {
    await mutate((db) => repo.gotRestockItem(db, r.id));
    successHaptic();
    track('restock_got', {});
    toast(r.barItemId ? `${r.name} is full again.` : `${r.name} is in My Bar.`);
  }

  async function shareList() {
    const lines = restock.map((r) => `• ${r.qty > 1 ? `${r.qty} × ` : ''}${r.name}`);
    await Share.share({ message: ['My restock list:', ...lines].join('\n') });
  }

  return (
    <Screen inTabs>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Restock
        </Text>
        <Text variant="secondary">Keep your list here and take it to any store. When you have it, tap Got it.</Text>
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
                <View style={styles.rowWrap}>
                  <Press
                    onPress={linked ? () => router.push(`/bottle/${linked.id}`) : undefined}
                    accessibilityLabel={linked ? `Open ${r.name}` : r.name}
                    style={styles.rowMain}>
                    <BottleThumb imageUri={linked?.imageUri} name={linked?.name ?? r.name} level={linked?.level ?? 1} w={40} h={54} />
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
                  {/* Beside the row's button, not inside it, so VoiceOver can reach it. */}
                  <Press onPress={() => setFinding(r.name)} accessibilityLabel={`Find ${r.name} at a store`} accessibilityHint="Shows the stores to search" style={styles.find}>
                    <Text style={styles.findText}>{FIND_AT_A_STORE}</Text>
                  </Press>
                </View>
                <View style={styles.rowSide}>
                  <Stepper value={r.qty} min={1} max={24} label={`How many ${r.name}`} onChange={(v) => mutate((db) => repo.setRestockQty(db, r.id, v))} />
                  <Button small kind="secondary" label="Got it" onPress={() => got(r)} accessibilityLabel={`Got ${r.name}. Mark it full in My Bar`} />
                  <Press onPress={() => mutate((db) => repo.removeRestock(db, r.id))} accessibilityLabel={`Remove ${r.name} from the list`} style={styles.remove}>
                    <Icon name="close" size={18} color={colors.dust} />
                  </Press>
                </View>
              </View>
            );
          })}
        </View>
      )}
      <DrinkField
        placeholder="Add something, like tonic or limes"
        value={newName}
        onChangeText={setNewName}
        onAdd={addItem}
        returnKeyType="done"
        accessibilityLabel="Add an item to the restock list"
        button={{ label: 'Add', icon: 'plus' }}
      />

      {restock.length && listReady ? <Button label="Shop on Instacart" loading={opening} onPress={wholeList} accessibilityHint="Opens your whole list on Instacart" /> : null}
      {restock.length ? <Button kind="secondary" icon="share" label="Share the list" onPress={shareList} /> : null}
      <Text variant="caption" style={styles.center}>
        {restock.length ? `${NO_SALE_LINE} ${ID_LINE}` : NO_SALE_LINE}
      </Text>

      <Text variant="caption" style={styles.center}>
        Please drink responsibly.
      </Text>
      <FindAtStoreSheet name={finding} where="restock" onClose={() => setFinding(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  rowWrap: { flex: 1 },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  rowText: { flex: 1, gap: 2 },
  find: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginLeft: 52 },
  findText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.brass, textDecorationLine: 'underline' },
  rowSide: { alignItems: 'flex-end', gap: 6 },
  remove: { minWidth: 44, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  store: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mono: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxblood, alignItems: 'center', justifyContent: 'center' },
  monoText: { fontFamily: fonts.serif, fontSize: 20, color: colors.brass },
  off: { opacity: 0.5 },
  got: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  center: { textAlign: 'center' },
});
