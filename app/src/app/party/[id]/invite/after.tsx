import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { gridColumns, useLayout } from '@/design/layout';
import * as repo from '@/data/repos';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { LiquidLine } from '@/design/components/LiquidLine';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, tapHaptic, warnHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { addHostPhoto, getInvite, headCount, hidePhoto, inviteLink, listAnswers, listPhotos, type Invite } from '@/lib/invites';
import { isLow, statusText } from '@/lib/levels';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

type Photo = { id: string; url: string; by: string };
const GAP = 4;

/** After the party: the guests' photos, what's left in the bar, restock and a thank-you. */
export default function AfterParty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const bar = useStore((s) => s.bar);
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const items = useQuery((db) => repo.listItems(db, id), [id]);
  const { columnWidth: width } = useLayout();
  const perRow = gridColumns(width, 3, 170);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [came, setCame] = useState(0);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Photo | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const inv = await getInvite(id);
      setInvite(inv);
      if (inv) {
        const [answers, pics] = await Promise.all([listAnswers(inv.id), listPhotos(inv.id)]);
        setCame(headCount(answers, 'going'));
        setPhotos(pics);
      }
    } catch {
      toast('Could not load the photos. Check your connection.', 'warn');
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!party) {
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="secondary">This party isn&apos;t here any more.</Text>
      </Screen>
    );
  }

  // Bottles from the bar that were on the drink list, lowest first.
  const used = new Set((items ?? []).map((i) => i.barItemId).filter(Boolean));
  const shelf = bar.filter((b) => used.has(b.id)).sort((a, b) => a.level - b.level);
  const low = shelf.filter((b) => isLow(b.level));
  const tile = Math.floor((width - 40 - GAP * (perRow - 1)) / perRow);
  const guestPhotos = photos.filter((p) => p.by !== (profile?.name ?? '')).length;

  async function addPhoto() {
    if (!invite) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    setAdding(true);
    try {
      await addHostPhoto(invite.id, res.assets[0].uri, profile?.name?.trim() || 'Host');
      successHaptic();
      await load();
    } catch {
      warnHaptic();
      toast('Could not add the photo. Try again.', 'warn');
    } finally {
      setAdding(false);
    }
  }

  function hide(p: Photo) {
    Alert.alert('Hide this photo?', 'Guests will not see it in the album any more.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Hide',
        style: 'destructive',
        onPress: async () => {
          try {
            await hidePhoto(p.id);
            setOpen(null);
            setPhotos(photos.filter((x) => x.id !== p.id));
            toast('Photo hidden');
          } catch {
            toast('Could not hide the photo.', 'warn');
          }
        },
      },
    ]);
  }

  async function restock() {
    for (const b of low) await mutate((db) => repo.addRestock(db, { name: b.name, category: b.category, barItemId: b.id }));
    tapHaptic();
    toast(`${plural(low.length, 'bottle')} on your restock list`);
    router.push('/restock');
  }

  async function sayThanks() {
    const link = invite ? `\nPhotos are on the invite: ${inviteLink(invite.token)}` : '';
    try {
      await Linking.openURL(`sms:&body=${encodeURIComponent(`Thanks for coming to ${invite?.draft.title ?? party!.title}!${link}`)}`);
      successHaptic();
    } catch {
      toast('Could not open Messages.', 'warn');
    }
  }

  return (
    <Screen footer={<Button label="Say thanks" icon="share" onPress={sayThanks} />}>
      <BackLink label="Party" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          After the party
        </Text>
        <Text variant="secondary">
          {invite ? `${plural(came, 'person', 'people')} said they'd come · ${plural(guestPhotos, 'photo')} from guests` : loading ? 'Loading…' : party.title}
        </Text>
      </View>

      {invite ? (
        <>
          <SectionTitle title="Photos" />
          <View style={styles.grid}>
            <Press onPress={addPhoto} disabled={adding} accessibilityRole="button" accessibilityLabel="Add your photo" style={[styles.add, { width: tile, height: tile }]}>
              <Icon name="plus" size={24} color={colors.brass} />
              <Text variant="caption">{adding ? 'Adding…' : 'Add yours'}</Text>
            </Press>
            {photos.map((p) => (
              <Press key={p.id} onPress={() => setOpen(p)} accessibilityRole="imagebutton" accessibilityLabel={`Photo from ${p.by || 'a guest'}`}>
                <Image source={{ uri: p.url }} style={{ width: tile, height: tile, borderRadius: 8 }} contentFit="cover" transition={150} />
              </Press>
            ))}
          </View>
          {!photos.length && !loading ? <Text variant="caption">Guests who said Going can add photos from the invite page.</Text> : null}
        </>
      ) : null}

      <SectionTitle title="What's left in your bar" />
      {shelf.length ? (
        <Card>
          {shelf.map((b, i) => (
            <View key={b.id} style={[styles.row, i > 0 && styles.line]} accessible accessibilityLabel={`${b.name}. ${statusText(b.level, b.packSize)}.`}>
              <BottleThumb imageUri={b.imageUri} category={b.category} level={b.level} w={32} h={44} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text variant="body" numberOfLines={1}>
                  {b.name}
                </Text>
                <LiquidLine level={b.level} />
              </View>
              <Text variant="caption" style={isLow(b.level) ? { color: colors.wineRose } : undefined}>
                {statusText(b.level, b.packSize)}
              </Text>
            </View>
          ))}
        </Card>
      ) : (
        <Text variant="secondary">None of the drinks on this list came from your bar.</Text>
      )}
      <View style={styles.actions}>
        <Button small kind="secondary" label="Update levels" onPress={() => router.push('/weekend-check')} />
        {low.length ? <Button small label={`Restock ${low.length}`} onPress={restock} /> : null}
      </View>
      <Text variant="caption">Please drink responsibly.</Text>

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.by ? `From ${open.by}` : 'Photo'}>
        {open ? <Image source={{ uri: open.url }} style={styles.big} contentFit="contain" accessibilityIgnoresInvertColors /> : null}
        <Button kind="secondary" label="Hide from the album" onPress={() => open && hide(open)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  add: { borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.brass, alignItems: 'center', justifyContent: 'center', gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  big: { width: '100%', aspectRatio: 3 / 4, maxHeight: 640, alignSelf: 'center', borderRadius: 12 },
});
