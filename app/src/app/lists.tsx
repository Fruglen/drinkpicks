import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { SafetySheet } from '@/features/safety/SafetySheet';
import { track } from '@/lib/analytics';
import { blockUser, browseLists, copyList, isSignedIn, NeedsAccount, type PublicList } from '@/lib/community';
import { crowdLabel } from '@/lib/crowd';
import { drinkKind, UNIT } from '@/lib/drink-kind';
import { kindLabel, PARTY_KINDS, type PartyKind } from '@/lib/party-kinds';
import { setPendingPlan } from '@/lib/plan-party';
import { useStore } from '@/state/store';

/** Public crowd lists: drink lists hosts chose to publish ("Nigerian wedding"). Copy one, or report it. */
export default function CrowdLists() {
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const version = useStore((s) => s.version);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [city, setCity] = useState(profile?.city ?? '');
  const [kind, setKind] = useState<PartyKind | null>(null);
  const [lists, setLists] = useState<PublicList[] | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<PublicList | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setLists(await browseLists(city || null, kind));
    } catch (e) {
      if (e instanceof NeedsAccount) setSignedIn(false);
      else setError('Could not load lists. Check your connection.');
    }
  }, [city, kind]);

  useEffect(() => {
    isSignedIn().then((ok) => {
      setSignedIn(ok);
      if (ok) void load();
    });
  }, [load]);

  useEffect(() => {
    const db = useStore.getState().db;
    if (db) repo.listHidden(db).then((h) => setHidden(new Set(h.filter((x) => x.kind === 'list' || x.kind === 'user').map((x) => x.target))));
  }, [version]);

  const shown = useMemo(() => (lists ?? []).filter((l) => !hidden.has(l.id) && !hidden.has(l.owner)), [lists, hidden]);

  async function copy(l: PublicList) {
    try {
      const r = await copyList(l.id);
      track('crowd_list_copied', { kind: r.kind });
      setPendingPlan({
        kind: r.kind,
        customKind: r.kind_label,
        crowd: r.crowd,
        likes: [],
        lines: r.items.map((it) => {
          const k = drinkKind(it.name, it.category);
          return { name: it.name, category: it.category, qty: it.qty, unit: it.unit ?? UNIT[k.kind], imageKey: null, have: false, barItemId: null, reason: `From "${r.title}"`, estimate: 0 };
        }),
      });
      router.push({ pathname: '/party/new', params: { plan: '1', title: r.title } });
    } catch {
      toast('Could not copy that list. Try again.', 'warn');
    }
  }

  if (signedIn === false) {
    return (
      <Screen footer={<Button label="Sign in or create an account" onPress={() => router.push('/sign-in')} />}>
        <BackLink label="Parties" />
        <Text variant="title" accessibilityRole="header">Crowd lists</Text>
        <Text variant="secondary">Drink lists other hosts shared, like &quot;Nigerian wedding&quot; or &quot;Game night for 12&quot;. Sign in to see and copy them.</Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackLink label="Parties" />
      <Text variant="title" accessibilityRole="header">Crowd lists</Text>
      <Text variant="secondary">Drink lists other hosts shared. Copy one to start your party, or open an upcoming party to ask to come and bring a drink.</Text>
      <Button small kind="ghost" label="Parties I asked to join" onPress={() => router.push('/my-requests')} />
      <Field label="City" value={city} onChangeText={setCity} placeholder="Any city" maxLength={60} onSubmitEditing={load} returnKeyType="search" />
      <View style={styles.wrap}>
        <Chip label="All" selected={kind === null} onPress={() => setKind(null)} />
        {PARTY_KINDS.map((k) => (
          <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />
        ))}
      </View>

      {error ? <Text variant="secondary" style={{ color: colors.wineRose }}>{error}</Text> : null}
      {lists === null && !error ? <ActivityIndicator color={colors.brass} /> : null}
      {lists && !shown.length ? <EmptyShelf icon="glass" title="No lists here yet" body="Share your own from a party: Share link, then Public crowd list." /> : null}

      {shown.map((l) => (
        <Card key={l.id}>
          <View style={styles.top}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3">{l.list_title}</Text>
              <Text variant="caption">
                {[kindLabel(l.kind, l.kind_label), crowdLabel(l.crowd), l.city, l.host_name ? `by ${l.host_name}` : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {!l.is_mine ? (
              <Press onPress={() => setMenu(l)} accessibilityLabel={`More for ${l.list_title}: report, hide or block`} hitSlop={10} style={styles.more}>
                <Text style={styles.dots}>•••</Text>
              </Press>
            ) : null}
          </View>
          <Text variant="secondary">{l.items.slice(0, 6).map((i) => i.name).join(', ')}{l.items.length > 6 ? ` and ${l.items.length - 6} more` : ''}</Text>
          {l.upcoming && !l.is_mine ? <Text variant="caption" style={{ color: colors.brass }}>{requestLabel(l.my_request)}</Text> : null}
          <View style={styles.row}>
            <Icon name="copy" size={14} color={colors.dust} />
            <Text variant="caption">{l.copies} copied · {l.votes} votes</Text>
            <View style={{ flex: 1 }} />
            {l.upcoming ? <Button small kind="secondary" label={l.is_mine ? 'Open' : 'See party'} onPress={() => router.push({ pathname: '/public-party/[id]', params: { id: l.id } })} /> : null}
            <Button small kind="secondary" label="Copy list" onPress={() => copy(l)} />
          </View>
        </Card>
      ))}

      <SafetySheet
        visible={!!menu}
        onClose={() => setMenu(null)}
        what={menu ? menu.list_title : ''}
        reportTarget={menu ? { kind: 'list', id: menu.id } : undefined}
        onHide={async () => {
          if (menu) await mutate((db) => repo.hide(db, 'list', menu.id, menu.list_title));
        }}
        blockLabel={menu?.host_name ? `Block ${menu.host_name}` : 'Block this host'}
        onBlock={async () => {
          if (!menu) return;
          await blockUser(menu.owner);
          await mutate((db) => repo.hide(db, 'user', menu.owner, menu.host_name || 'A host', true));
          void load();
        }}
      />
    </Screen>
  );
}

function requestLabel(s: PublicList['my_request']): string {
  if (s === 'accepted') return 'You are in';
  if (s === 'pending') return 'You asked to come';
  if (s === 'declined') return 'Not accepted this time';
  return 'Upcoming party: ask to come and bring a drink';
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  more: { paddingHorizontal: 8, paddingVertical: 4 },
  dots: { color: colors.champagne, fontSize: 16, letterSpacing: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
});
