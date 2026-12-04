import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { EmptyShelf } from '@/design/components/Empty';
import { DrinkLine } from '@/design/components/PartyBits';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { plural, shortDate } from '@/lib/format';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';

export default function PastParty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const items = useQuery((db) => repo.listItems(db, id), [id]);

  if (!party) {
    return (
      <Screen>
        <BackLink label="Parties" />
        <EmptyShelf icon="calendar" title="This party isn't here" action="Back to Parties" onAction={() => router.replace('/parties')} />
      </Screen>
    );
  }

  const line = [shortDate(party.dateTime), party.guestCount ? plural(party.guestCount, 'guest') : null, party.isMine ? 'Your party' : party.hostName ? `Hosted by ${party.hostName}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen footer={items?.length ? <Button icon="copy" label="Use this list for my party" onPress={() => router.push({ pathname: '/party/new', params: { copy: party.id } })} /> : undefined}>
      <BackLink label="Parties" />
      <View style={styles.head}>
        <Text variant="overline">{party.isMine ? 'My past party' : "A friend's past party"}</Text>
        <Text variant="title" accessibilityRole="header">
          {party.title}
        </Text>
        <Text variant="secondary">{line}</Text>
      </View>
      <SectionTitle title="What they served" />
      {items && items.length === 0 ? <Text variant="secondary">No drinks were listed.</Text> : null}
      <View style={styles.list}>
        {(items ?? []).map((it) => (
          <DrinkLine
            key={it.id}
            name={it.name}
            note={`${it.qty} ${it.unit ?? (it.qty === 1 ? 'bottle' : 'bottles')}`}
            imageKey={it.imageKey}
            category={it.imageKey ? it.category : null}
            right={
              it.wentFast ? (
                <View style={styles.fast} accessibilityLabel="Went fast">
                  <Text variant="caption" style={{ color: colors.champagne }}>
                    Went fast
                  </Text>
                </View>
              ) : undefined
            }
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  fast: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.brass },
});
