// After a party: keep the drinks you liked. They go on your Tried out list, on this phone only.
import { StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { track } from '@/lib/analytics';
import { successHaptic } from '@/lib/feel';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function LikedDrinks({ drinks, party, date }: { drinks: string[]; party: string; date: string | null }) {
  const mutate = useStore((s) => s.mutate);
  const tried = useQuery((db) => repo.listTried(db), []) ?? [];
  if (!drinks.length) return null;

  const save = async (name: string) => {
    await mutate((db) => repo.addTried(db, { name, place: party, triedAt: date ?? undefined }).then(() => {}));
    successHaptic();
    track('party_drink_saved', {});
    toast(`${name} is on your Tried out list`);
  };

  return (
    <Card>
      <Text variant="h3">Liked a drink here? Save it</Text>
      <Text variant="caption">Saved drinks go on your Tried out list, with this party as the place.</Text>
      {drinks.map((name) => {
        const saved = tried.some((t) => same(t.name, name.slice(0, 80)) && !!t.place && same(t.place, party.slice(0, 80)));
        return (
          <View key={name} style={styles.row}>
            <Text variant="body" style={{ flex: 1 }}>{name}</Text>
            {saved ? <Text variant="caption" style={{ color: colors.sage }}>Saved</Text> : <Button small kind="secondary" label="Save" onPress={() => save(name)} accessibilityLabel={`Save ${name}`} />}
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
