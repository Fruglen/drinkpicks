import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { dayOnly } from '@/features/stores/StoreOffers';
import { amIAdmin, NeedsAccount } from '@/lib/community';
import { plural } from '@/lib/format';
import { NO_SALE_LINE } from '@/lib/links';
import { kindLabel } from '@/lib/party-kinds';
import {
  adminStores,
  myStore,
  registerStore,
  setStoreStatus,
  storeFormProblem,
  storeInbox,
  storePartyLists,
  type AdminStore,
  type InboxRow,
  type MyStore,
  type StoreForm,
  type StorePartyList,
} from '@/lib/stores';

type Tab = 'lists' | 'chats';

/**
 * For licensed liquor stores: sign up with the TABC permit, wait for the team's check, then see
 * party drink lists in your city, send an offer and chat with the host or guests. Customers buy at
 * the store. Drinkpicks never sells alcohol and takes no payment for drinks.
 */
export default function Stores() {
  const [store, setStore] = useState<MyStore | null | undefined>(undefined);
  const [needsAccount, setNeedsAccount] = useState(false);
  const [editing, setEditing] = useState(false);
  const [admin, setAdmin] = useState(false);

  const load = useCallback(async () => {
    try {
      setStore(await myStore());
      setAdmin(await amIAdmin());
    } catch (e) {
      if (e instanceof NeedsAccount) setNeedsAccount(true);
      else setStore(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (needsAccount) {
    return (
      <Screen footer={<Button label="Sign in or create an account" onPress={() => router.push('/sign-in')} />}>
        <BackLink label="Settings" />
        <Text variant="title" accessibilityRole="header">For liquor stores</Text>
        <Text variant="secondary">Sign in with your store&apos;s account to offer to fill party drink lists near you.</Text>
      </Screen>
    );
  }
  if (store === undefined) {
    return (
      <Screen>
        <BackLink label="Settings" />
        <ActivityIndicator color={colors.brass} />
      </Screen>
    );
  }

  return (
    <Screen>
      <BackLink label="Settings" />
      <Text variant="title" accessibilityRole="header">For liquor stores</Text>
      {!store || editing ? (
        <SignUp store={store} onDone={() => { setEditing(false); void load(); }} />
      ) : store.status === 'pending' ? (
        <Card tinted>
          <Text variant="h3">We are checking your permit</Text>
          <Text variant="secondary">{store.name}, permit {store.permit}. Once the team checks it with the TABC, you will see party lists in {store.city}.</Text>
          <Button small kind="ghost" label="Change store details" onPress={() => setEditing(true)} />
        </Card>
      ) : store.status === 'suspended' ? (
        <Card>
          <Text variant="body">This store is paused. Write to support to find out why.</Text>
        </Card>
      ) : (
        <Verified store={store} onEdit={() => setEditing(true)} />
      )}
      {admin ? <AdminStores /> : null}
      <Text variant="caption" style={{ color: colors.dust }}>{NO_SALE_LINE} Customers pay at your store.</Text>
    </Screen>
  );
}

function SignUp({ store, onDone }: { store: MyStore | null; onDone: () => void }) {
  const [f, setF] = useState<StoreForm>({ name: store?.name ?? '', permit: store?.permit ?? '', address: store?.address ?? '', city: store?.city ?? '', phone: store?.phone ?? '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof StoreForm) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    const problem = storeFormProblem(f);
    if (problem) return toast(problem, 'warn');
    setBusy(true);
    try {
      const status = await registerStore(f);
      toast(status === 'verified' ? 'Saved' : 'Sent. The team will check your permit.');
      onDone();
    } catch {
      toast('Could not save. Check the details and try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Text variant="secondary">
        Licensed Texas liquor stores can see party drink lists in their city, offer to have the drinks ready, and chat with the host or guests. Customers buy at your store. We check your TABC permit before you see any list.
      </Text>
      <Field label="Store name" value={f.name} onChangeText={set('name')} maxLength={80} placeholder="Elm Street Liquor" />
      <Field label="TABC permit number" value={f.permit} onChangeText={set('permit')} maxLength={14} autoCapitalize="characters" placeholder="P123456" hint="As printed on your permit. Changing it starts a new check." />
      <Field label="Store address" value={f.address} onChangeText={set('address')} maxLength={160} placeholder="400 Elm St, Dallas, TX 75201" />
      <Field label="City" value={f.city} onChangeText={set('city')} maxLength={60} placeholder="Dallas" hint="You see party lists from this city." />
      <Field label="Store phone (optional)" value={f.phone} onChangeText={set('phone')} maxLength={30} keyboardType="phone-pad" />
      <Button label={store ? 'Save store details' : 'Send for checking'} onPress={save} loading={busy} />
    </>
  );
}

function Verified({ store, onEdit }: { store: MyStore; onEdit: () => void }) {
  const [tab, setTab] = useState<Tab>('lists');
  const [lists, setLists] = useState<StorePartyList[] | null>(null);
  const [chats, setChats] = useState<InboxRow[] | null>(null);
  const [error, setError] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setError(false);
      storePartyLists().then(setLists).catch(() => setError(true));
      storeInbox().then(setChats).catch(() => setError(true));
    }, []),
  );

  return (
    <>
      <Text variant="secondary">{store.name} · {store.city}</Text>
      <View style={styles.tabs}>
        <Chip label="Party lists" selected={tab === 'lists'} onPress={() => setTab('lists')} />
        <Chip label={chats?.length ? `Chats (${chats.length})` : 'Chats'} selected={tab === 'chats'} onPress={() => setTab('chats')} />
      </View>
      {error ? <Text variant="secondary" style={{ color: colors.wineRose }}>Could not load. Check your connection.</Text> : null}

      {tab === 'lists' ? (
        <>
          {lists === null && !error ? <ActivityIndicator color={colors.brass} /> : null}
          {lists && !lists.length ? <EmptyShelf icon="glass" title="No party lists yet" body={`Upcoming parties in ${store.city} show here when hosts let stores see their list.`} /> : null}
          {lists?.map((l) => (
            <Press key={l.id} onPress={() => router.push({ pathname: '/stores/party/[id]', params: { id: l.id } })} accessibilityLabel={`${l.list_title ?? kindLabel(l.kind, l.kind_label)}. ${plural(l.items.length, 'drink')}`}>
              <Card>
                <Text variant="h3">{l.list_title ?? kindLabel(l.kind, l.kind_label)}</Text>
                <Text variant="caption">{[l.party_day ? dayOnly(l.party_day) : null, l.guest_count ? plural(l.guest_count, 'guest') : null, plural(l.items.length, 'drink')].filter(Boolean).join(' · ')}</Text>
                <Text variant="secondary">{l.items.slice(0, 5).map((i) => i.name).join(', ')}{l.items.length > 5 ? ` and ${l.items.length - 5} more` : ''}</Text>
                <Text variant="caption" style={{ color: colors.brass }}>{l.my_offer?.status === 'open' ? 'You sent an offer' : 'Send an offer'}</Text>
              </Card>
            </Press>
          ))}
        </>
      ) : (
        <>
          {chats && !chats.length ? <Text variant="secondary">No chats yet. Hosts and guests can message you after you send an offer.</Text> : null}
          {chats?.map((c) => (
            <Press key={c.id} onPress={() => router.push({ pathname: '/stores/chat/[id]', params: { id: c.id } })} accessibilityLabel={`Chat with ${c.customer_name}`}>
              <Card>
                <Text variant="h3">{c.customer_name}</Text>
                <Text variant="caption">{[kindLabel(c.kind, c.kind_label), c.party_day ? dayOnly(c.party_day) : null].filter(Boolean).join(' · ')}</Text>
                {c.last ? <Text variant="secondary" numberOfLines={2}>{c.last}</Text> : null}
              </Card>
            </Press>
          ))}
        </>
      )}
      <Button small kind="ghost" label="Change store details" onPress={onEdit} />
    </>
  );
}

/** Team only: check new stores' TABC permits by hand, and see leads per store. */
function AdminStores() {
  const [rows, setRows] = useState<AdminStore[] | null>(null);
  const load = useCallback(() => {
    adminStores().then(setRows).catch(() => setRows(null));
  }, []);
  useFocusEffect(load);
  if (!rows) return null;
  async function set(s: AdminStore, status: AdminStore['status']) {
    try {
      await setStoreStatus(s.id, status);
      load();
    } catch {
      toast('Could not change the store. Try again.', 'warn');
    }
  }
  return (
    <Card>
      <Text variant="h3">Check stores (team only)</Text>
      <Text variant="caption">Look up each permit on the TABC public inquiry site before you verify it.</Text>
      {rows.map((s) => (
        <View key={s.id} style={styles.admin}>
          <Text variant="body">{s.name} · {s.permit}</Text>
          <Text variant="caption">{s.address} · {s.status} · {s.leads_30d} leads, {s.offers_30d} offers in 30 days</Text>
          <View style={styles.tabs}>
            {s.status !== 'verified' ? <Button small label="Verify" onPress={() => set(s, 'verified')} /> : null}
            {s.status !== 'suspended' ? <Button small kind="danger" label="Pause" onPress={() => set(s, 'suspended')} /> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  admin: { gap: 4, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
