import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Group, InfoRow, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { isAnalyticsOn } from '@/lib/analytics';
import { isLockOn } from '@/lib/app-lock';
import { isBackupOn, lastBackupAt } from '@/lib/backup';
import { shortDate, time } from '@/lib/format';
import { supabase, useSession } from '@/lib/supabase';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

type Account = { invites: number; lists: number };

/** Privacy at a glance: what is on this phone, what is in the account, who sees what, and the switches. */
export default function Privacy() {
  const session = useSession();
  const bar = useStore((s) => s.bar);
  const parties = useStore((s) => s.parties);
  const friends = useStore((s) => s.friends);
  const wishlist = useStore((s) => s.wishlist);
  const local = useQuery(
    async (db) => ({
      tried: (await repo.listTried(db)).length,
      backupOn: await isBackupOn(db),
      backupAt: await lastBackupAt(db),
      lock: await isLockOn(db),
    }),
    [],
  );
  const [stats, setStats] = useState<boolean | null>(null);
  const [account, setAccount] = useState<Account | null>(null);

  useFocusEffect(
    useCallback(() => {
      isAnalyticsOn().then(setStats).catch(() => setStats(null));
      const sb = supabase();
      const uid = session?.user.id;
      if (!sb || !uid) {
        setAccount(null);
        return;
      }
      Promise.all([
        sb.from('invites').select('id', { count: 'exact', head: true }).eq('owner', uid),
        sb.from('shared_party').select('id', { count: 'exact', head: true }).eq('owner', uid),
      ])
        .then(([i, l]) => setAccount({ invites: i.count ?? 0, lists: l.count ?? 0 }))
        .catch(() => setAccount(null));
    }, [session?.user.id]),
  );

  const own = bar.filter((b) => !b.isSample);
  const mine = parties.filter((p) => !p.isSample);

  return (
    <Screen>
      <BackLink label="Settings" />
      <View style={{ gap: 6 }}>
        <Text variant="title" accessibilityRole="header">
          Your privacy
        </Text>
        <Text variant="secondary">What Drinkpicks keeps, where it is, and who can see it.</Text>
      </View>

      <SectionTitle title="On this phone" />
      <Group>
        <InfoRow label="Bottles" value={String(own.length)} />
        <InfoRow label="Parties" value={String(mine.length)} />
        <InfoRow label="Friends" value={String(friends.length)} />
        <InfoRow label="Wishlist" value={String(wishlist.length)} />
        <InfoRow label="Tried out" value={String(local?.tried ?? 0)} last />
      </Group>
      <Text variant="caption">Saved on this phone. When cloud backup is on, a copy is in your account too. Label photos are read on the phone and not uploaded. Make it 3D sends only the bottle, cut out of your photo.</Text>

      <SectionTitle title="In your account" />
      {session ? (
        <>
          <Group>
            <InfoRow
              label="Cloud backup"
              value={!local ? '…' : !local.backupOn ? 'Off' : local.backupAt ? `On · ${shortDate(local.backupAt)}, ${time(local.backupAt)}` : 'On'}
            />
            <InfoRow label="Party invites you host" value={account ? String(account.invites) : '…'} />
            <InfoRow label="Shared party lists" value={account ? String(account.lists) : '…'} last />
          </Group>
          <Text variant="caption">Other users cannot see your backup. An invite and its answers are kept until you delete the invite. Its link stops working 30 days after the party, unless you pick another date.</Text>
        </>
      ) : (
        <Text variant="secondary">No account, so your bar is not copied online. If you answer an invite, the host gets your answer and it is kept with the invite.</Text>
      )}

      <SectionTitle title="Who sees what" />
      <Group>
        <InfoRow label="Your bar" value="Only you" />
        <InfoRow label="Household bar" value="People in your household" />
        <InfoRow label="Share my bar" value="People you send it to" />
        <InfoRow label="Party invites" value="People with the link" />
        <InfoRow label="Full party address" value="Guests going or maybe" />
        <InfoRow label="What guests like to drink" value="Host and cohosts" />
        <InfoRow label="Public crowd lists" value="Other signed-in people" last />
      </Group>

      <SectionTitle title="Your switches" />
      <Group>
        <InfoRow label="App Lock" value={local ? (local.lock ? 'On' : 'Off') : '…'} valueColor={local?.lock ? colors.sage : undefined} />
        <InfoRow label="Usage and crash stats" value={stats == null ? '…' : stats ? 'On' : 'Off'} last />
      </Group>
      <Text variant="caption">Usage stats never include your name, email or drink names. If you are signed in, crash reports are saved with your account.</Text>
      <Button kind="secondary" label="Change in Settings" onPress={() => router.back()} />
      <Text variant="caption">{`Export or erase what is on this phone in Settings, under Your data.${session ? ' Delete my account also deletes what is saved with your account on our server. Answers you gave on other people\'s invites stay, so leave those invites first.' : ''}`}</Text>
    </Screen>
  );
}
