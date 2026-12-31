// On a bottle's page: what is happening with its 3D bottle, and the button to make it from your own photo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { brandBottleFor } from '@/data/brand-bottles';
import { artKey, artOnItsWay, forgetArt, remoteArtFor, type RemoteArt } from '@/data/remote-bottles';
import { Button } from '@/design/components/Button';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { BottlePhotoScanner, forgetTempPhoto, pickLabelPhoto, type LabelShot } from '@/features/scan/BottlePhotoScanner';
import { track } from '@/lib/analytics';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { canMake3D, make3D, MAKE_3D_MESSAGE, offersMake3D, reportArt } from '@/lib/make-3d';

type Bottle = { name: string; category?: string | null; sizeMl?: number | null };

/** The made-on-request 3D bottle for one bottle, and a way to look again. */
export function useBottleArt(b: Bottle | null | undefined) {
  const [art, setArt] = useState<RemoteArt | undefined>();
  const { name, category, sizeMl } = b ?? {};
  const load = useCallback(async () => {
    const key = artKey(name);
    if (!name || !key || brandBottleFor(name)) return undefined;
    return (await remoteArtFor([{ name, category, sizeMl }]))[key];
  }, [name, category, sizeMl]);
  useEffect(() => {
    let live = true;
    void load().then((a) => {
      if (live) setArt(a);
    });
    return () => {
      live = false;
    };
  }, [load]);
  const refresh = useCallback(async () => setArt(await load()), [load]);
  return { art, refresh };
}

export function MakeIt3D({ bottle, art, refresh }: { bottle: Bottle; art: RemoteArt | undefined; refresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const pickNext = useRef(false);

  const use = async (shot: LabelShot | null) => {
    setOpen(false);
    if (!shot) {
      setNote(MAKE_3D_MESSAGE.no_bottle);
      return;
    }
    setBusy(true);
    setNote(null);
    const result = await make3D(bottle, shot);
    forgetTempPhoto(shot.uri);
    setBusy(false);
    setNote(MAKE_3D_MESSAGE[result]);
    track('bottle_3d_sent', { result });
    if (result === 'sent' || result === 'made') {
      successHaptic();
      await refresh();
    } else warnHaptic();
  };

  const report = () =>
    Alert.alert('Is this the wrong bottle?', `We'll check the picture for ${bottle.name} and take it off your shelf.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report it',
        style: 'destructive',
        onPress: async () => {
          const ok = await reportArt(bottle.name);
          if (ok) forgetArt(bottle.name);
          toast(ok ? 'Thank you. We will check it.' : "That didn't send. Try again later.", ok ? undefined : 'warn');
        },
      },
    ]);

  const offer = canMake3D() && offersMake3D(bottle.name, art);
  if (!offer && !note && !artOnItsWay(art) && !art?.fromPhoto) return null;
  return (
    <View style={styles.wrap}>
      {note ? (
        <Text variant="secondary" accessibilityLiveRegion="polite">{note}</Text>
      ) : artOnItsWay(art) ? (
        <Text variant="secondary">The 3D bottle is on its way. It is usually ready in a few hours.</Text>
      ) : offer ? (
        <Text variant="secondary">We don&apos;t have this bottle in 3D yet. Take a photo of yours and we&apos;ll make it, for you and everyone who has one.</Text>
      ) : null}
      {offer ? <Button label="Make it 3D" icon="camera" loading={busy} onPress={() => setOpen(true)} accessibilityHint="Opens the camera to photograph the bottle" /> : null}
      {art?.fromPhoto ? <Button small kind="ghost" label="Wrong picture?" onPress={report} /> : null}
      <BottlePhotoScanner
        visible={open}
        purpose="make3d"
        onClose={() => setOpen(false)}
        onShot={use}
        onPick={() => {
          pickNext.current = true;
          setOpen(false);
        }}
        onClosed={async () => {
          if (!pickNext.current) return;
          pickNext.current = false;
          const picked = await pickLabelPhoto(() => setBusy(true)).catch(() => null);
          setBusy(false);
          if (picked) void use(picked);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 10 } });
