import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { isSignedIn } from '@/lib/community';
import { getInvite, headCount, listAnswers } from '@/lib/invites';

type Summary = { going: number; maybe: number; answers: number } | null;

/**
 * The one way into invites from the party screen (host only). Before an invite: "Drinks are set".
 * After: "Who's coming", or the after-party view once the party is over. The party flow itself is unchanged.
 */
export function InviteEntry({ partyId, hasDrinks, over }: { partyId: string; hasDrinks: boolean; over: boolean }) {
  const [summary, setSummary] = useState<Summary | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        if (!(await isSignedIn())) return live && setSummary(null);
        const inv = await getInvite(partyId).catch(() => null);
        if (!inv) return live && setSummary(null);
        const rs = await listAnswers(inv.id).catch(() => []);
        if (live) setSummary({ going: headCount(rs, 'going'), maybe: headCount(rs, 'maybe'), answers: rs.length });
      })();
      return () => {
        live = false;
      };
    }, [partyId]),
  );

  if (summary === undefined) return null;

  if (summary) {
    const go = over ? '/party/[id]/invite/after' : '/party/[id]/invite/guests';
    const title = over ? 'After the party' : "Who's coming";
    const line = summary.answers ? `${summary.going} going · ${summary.maybe} maybe` : 'No answers yet';
    return (
      <Card onPress={() => router.push({ pathname: go, params: { id: partyId } })} accessibilityLabel={`${title}. ${line}.`}>
        <Row icon={over ? 'image' : 'friends'} title={title} line={over ? 'Photos, what is left, restock' : line} />
      </Card>
    );
  }

  return (
    <Card
      tinted
      onPress={() => router.push({ pathname: hasDrinks ? '/party/[id]/drinks-set' : '/party/[id]/invite/edit', params: { id: partyId } })}
      accessibilityLabel={hasDrinks ? 'Drinks are set. Invite your guests.' : 'Invite your guests.'}
    >
      <Row icon="share" title={hasDrinks ? 'Drinks are set' : 'Invite your guests'} line={hasDrinks ? 'Next: invite your guests' : 'One link. Guests answer in their browser.'} />
    </Card>
  );
}

function Row({ icon, title, line }: { icon: 'friends' | 'share' | 'image'; title: string; line: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.icon}>
        <Icon name={icon} size={22} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="h3">{title}</Text>
        <Text variant="caption">{line}</Text>
      </View>
      <Icon name="chevronRight" size={18} color={colors.dust} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, alignItems: 'center', justifyContent: 'center' },
});
