import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { DrinkLine } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { LikedDrinks } from '@/features/party/LikedDrinks';
import { SafetySheet } from '@/features/safety/SafetySheet';
import { track } from '@/lib/analytics';
import { getSharedParty, isPartyOver, rateShared, reportSharedParty, voteShared, type SharedItem, type SharedParty } from '@/lib/community';
import { selectHaptic } from '@/lib/feel';
import { dayDate, plural } from '@/lib/format';
import { NO_SALE_LINE, PARTY_TOKEN_RE } from '@/lib/links';
import { kindLabel } from '@/lib/party-kinds';

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`${label}, ${value || 'no'} stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Press key={n} onPress={() => onChange(n)} accessibilityLabel={`${n} star${n > 1 ? 's' : ''} for ${label}`} hitSlop={6} style={styles.star}>
          <Icon name="star" size={22} color={n <= value ? colors.brass : colors.line} filled={n <= value} />
        </Press>
      ))}
    </View>
  );
}

/**
 * A party someone shared with you (drinkpicks://p/{token}, or the web page's "Open in Drinkpicks").
 * The drink list, votes and stars are only here in the app: the web page shows the party name and
 * a button to get Drinkpicks (Glen, December 10).
 */
export default function SharedPartyScreen() {
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const token = String(raw ?? '').toLowerCase();
  const valid = PARTY_TOKEN_RE.test(token);
  const [party, setParty] = useState<SharedParty | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  const load = useCallback(async () => {
    if (!valid) return;
    setError(false);
    try {
      setParty(await getSharedParty(token));
    } catch {
      setError(true);
    }
  }, [token, valid]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const replace = (it: SharedItem) => setParty((p) => (p ? { ...p, items: p.items.map((x) => (x.id === it.id ? it : x)) } : p));

  async function vote(it: SharedItem) {
    selectHaptic();
    setBusy(it.id);
    try {
      const votes = await voteShared(token, it.id, !it.my_vote);
      replace({ ...it, my_vote: !it.my_vote, votes });
      if (!it.my_vote) track('drink_voted', { where: 'shared_party' });
    } catch {
      toast('That did not work. Check your connection and try again.', 'warn');
    } finally {
      setBusy(null);
    }
  }

  async function rate(it: SharedItem, n: number) {
    selectHaptic();
    try {
      await rateShared(token, it.id, n);
      replace({ ...it, my_stars: n });
      track('recap_rated', { stars: n });
    } catch {
      toast('That did not work. Check your connection and try again.', 'warn');
    }
  }

  if (!valid || party === null) {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">This link does not work</Text>
        <Text variant="secondary">The host may have stopped sharing it. Ask them for a new link.</Text>
      </Screen>
    );
  }

  if (party === undefined) {
    return (
      <Screen>
        <BackLink label="Back" />
        {error ? (
          <>
            <Text variant="secondary">Could not load the party. Check your connection.</Text>
            <Button small kind="secondary" label="Try again" onPress={load} />
          </>
        ) : (
          <ActivityIndicator color={colors.brass} />
        )}
      </Screen>
    );
  }

  const over = isPartyOver(party.party_date);
  const sub = [
    kindLabel(party.kind, party.kind_label),
    party.party_date ? dayDate(party.party_date) : null,
    party.guest_count ? plural(party.guest_count, 'guest') : null,
    party.host_name ? `Hosted by ${party.host_name}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen>
      <BackLink label="Back" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">{party.title}</Text>
        <Text variant="secondary">{sub}</Text>
      </View>
      <Text variant="secondary">{over ? 'Tap the stars to rate what you drank.' : 'Vote for the drinks you want. The host sees the votes.'}</Text>

      {party.items.length === 0 ? (
        <Card>
          <Text variant="body">No drinks on the list yet.</Text>
        </Card>
      ) : null}
      <View style={styles.list}>
        {party.items.map((it) => {
          const amount = plural(it.qty, it.unit || 'bottle');
          const note = [amount, it.covered ? 'Covered' : null, it.stars ? `${it.stars}★` : null].filter(Boolean).join(' · ');
          return (
            <DrinkLine
              key={it.id}
              name={it.name}
              note={note}
              category={it.category}
              right={
                over ? (
                  <Stars value={it.my_stars ?? 0} onChange={(n) => rate(it, n)} label={it.name} />
                ) : (
                  <Press
                    onPress={() => vote(it)}
                    disabled={busy === it.id}
                    accessibilityLabel={`${it.my_vote ? 'Remove my vote for' : 'Vote for'} ${it.name}. ${plural(it.votes, 'vote')}.`}
                    accessibilityState={{ selected: it.my_vote }}
                    style={[styles.vote, it.my_vote && styles.voted]}>
                    <Text style={styles.voteText}>▲ {it.votes}</Text>
                  </Press>
                )
              }
            />
          );
        })}
      </View>

      {over ? <LikedDrinks drinks={[...new Set(party.items.map((it) => it.name))]} party={party.title} date={party.party_date} /> : null}

      <Button small kind="ghost" label="Report this party" onPress={() => setMenu(true)} />
      <Text variant="caption" style={{ color: colors.dust }}>{NO_SALE_LINE} Please drink responsibly and plan your ride home.</Text>

      <SafetySheet visible={menu} onClose={() => setMenu(false)} what={party.title} onReport={(reason, note) => reportSharedParty(token, reason, note)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  stars: { flexDirection: 'row' },
  star: { padding: 2 },
  vote: { minWidth: 52, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  voted: { backgroundColor: colors.oxbloodDark, borderColor: colors.oxblood },
  voteText: { fontFamily: fonts.bold, fontSize: 14, color: colors.brass },
});
