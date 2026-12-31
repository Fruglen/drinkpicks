import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { extractTextFromImage, isSupported } from 'expo-text-extractor';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, View } from 'react-native';
import { MODAL_ORIENTATIONS } from '@/design/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/design/components/Button';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';

/** Deletes a temporary label photo once it has been read. */
export function forgetTempPhoto(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Temporary files are cleared by iOS anyway.
  }
}

/** Gives up after `ms` so the screen never hangs on "Looking it up". */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/**
 * Reads the text on a bottle label, on the phone. Returns the lines it found.
 * The reader shrinks the photo and turns it the right way up itself (see patches/expo-text-extractor).
 */
async function readLabel(uri: string): Promise<string[]> {
  const lines = await withTimeout(extractTextFromImage(uri), 15000);
  return lines.map((l) => l.trim()).filter(Boolean);
}

/** A label photo that was read. `uri` is a temporary file, only read to find the bottle: delete it with forgetTempPhoto. */
export type LabelShot = { lines: string[]; uri: string; fromCamera: boolean };

/**
 * Lets the person pick one photo with Apple's photo picker (no photo library access needed) and reads its label.
 * Call it only after the camera screen has closed: iOS hides the picker behind a full-screen modal.
 * `onPicked` runs once they have chosen a photo, before it is read. Returns null if they cancel.
 */
export async function pickLabelPhoto(onPicked?: () => void): Promise<LabelShot | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false });
  const uri = res.canceled ? null : res.assets[0]?.uri;
  if (!uri) return null;
  onPicked?.();
  try {
    return { lines: await readLabel(uri), uri, fromCamera: false };
  } catch {
    return { lines: [], uri, fromCamera: false };
  }
}

/**
 * Full-screen camera for "Snap the bottle". The person takes one photo of the front label
 * (or picks one they already have). The photo is read on the phone to name the bottle, then
 * deleted. It is never saved or uploaded, except with purpose "make3d", which says so.
 */
export function BottlePhotoScanner({
  visible,
  onClose,
  onClosed,
  onShot,
  onBarcode,
  onPick,
  purpose = 'label',
}: {
  visible: boolean;
  /** "make3d": the whole bottle is photographed and sent (cut out) to make its 3D bottle. */
  purpose?: 'label' | 'make3d';
  onClose: () => void;
  /** Runs once the camera screen has fully gone. Open the next screen (photo picker, barcode) here. */
  onClosed?: () => void;
  onShot: (shot: LabelShot | null) => void;
  onBarcode?: () => void;
  onPick: () => void;
}) {
  const whole = purpose === 'make3d';
  const insets = useSafeAreaInsets();
  const [permission, request] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const finish = async (uri: string) => {
    try {
      onShot({ lines: await readLabel(uri), uri, fromCamera: true });
    } catch {
      onShot({ lines: [], uri, fromCamera: true });
    } finally {
      setBusy(false);
    }
  };

  const snap = async () => {
    if (busy || !camera.current) return;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: whole ? 0.9 : 0.7, shutterSound: false });
      if (!photo?.uri) throw new Error('no photo');
      await finish(photo.uri);
    } catch {
      setBusy(false);
      onShot(null);
    }
  };

  const pick = () => {
    if (!busy) onPick();
  };

  return (
    <Modal visible={visible} animationType="slide" onShow={() => setBusy(false)} onDismiss={onClosed} onRequestClose={onClose} presentationStyle="fullScreen" supportedOrientations={[...MODAL_ORIENTATIONS]}>
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
        ) : (
          <View style={styles.ask}>
            <Icon name="camera" size={48} color={colors.brass} />
            <Text variant="h2" style={{ textAlign: 'center' }}>Snap the bottle</Text>
            <Text variant="secondary" style={{ textAlign: 'center' }}>{whole ? 'Take one photo of the whole bottle. Your phone cuts the bottle out and sends only that, so nothing behind it leaves your phone.' : 'Take one photo of the front label. Drinkpicks reads it on your phone, then deletes the photo. It is never saved or uploaded.'}</Text>
            {permission && !permission.canAskAgain ? (
              <Button label="Open Settings" onPress={() => Linking.openSettings()} />
            ) : (
              <Button label="Allow camera" onPress={request} />
            )}
            <Button kind="secondary" label="Choose a photo instead" onPress={pick} />
          </View>
        )}

        {permission?.granted ? (
          <>
            <View style={styles.frameWrap} pointerEvents="none">
              <View style={[styles.frame, whole && styles.tall]} />
              <Text style={styles.hint}>{busy ? 'Reading the label…' : whole ? 'Fit the whole bottle in the frame' : 'Fit the front label in the frame'}</Text>
              {whole && !busy ? <Text style={[styles.hint, styles.tip]}>Label facing you, in good light, with nothing in front. Only the bottle is sent, and everyone who has it will see it in 3D.</Text> : null}
            </View>
            <View style={[styles.bar, { paddingBottom: insets.bottom + 18 }]}>
              <Press onPress={pick} accessibilityLabel="Choose a photo" accessibilityHint="Pick a photo of a bottle you already took" style={styles.side}>
                <Icon name="image" size={24} color={colors.cream} />
                <Text style={styles.sideText}>Photos</Text>
              </Press>
              <Press onPress={snap} disabled={busy || !ready} accessibilityLabel="Take photo" accessibilityHint="Reads the bottle label" style={[styles.shutter, (busy || !ready) && { opacity: 0.6 }]}>
                {busy ? <ActivityIndicator color={colors.deepInk} /> : <View style={styles.shutterInner} />}
              </Press>
              {onBarcode ? (
                <Press onPress={onBarcode} accessibilityLabel="Scan the barcode instead" style={styles.side}>
                  <Icon name="barcode" size={24} color={colors.cream} />
                  <Text style={styles.sideText}>Barcode</Text>
                </Press>
              ) : (
                <View style={styles.side} />
              )}
            </View>
          </>
        ) : null}

        <Press onPress={onClose} accessibilityLabel="Close camera" style={[styles.close, { top: insets.top + 8 }]}>
          <Icon name="close" size={22} color={colors.cream} strokeWidth={2.2} />
        </Press>
        {!isSupported ? <Text style={[styles.hint, styles.unsupported]}>This phone can&apos;t read labels. Type the name instead.</Text> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.deepInk },
  ask: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 16, paddingBottom: 120 },
  frame: { width: 240, height: 340, borderRadius: 28, borderWidth: 2, borderColor: colors.brass },
  tall: { width: 190, height: 430 },
  tip: { fontSize: 13, textAlign: 'center', maxWidth: 300 },
  hint: { color: colors.cream, fontSize: 15, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingTop: 18, backgroundColor: 'rgba(15,9,10,0.55)' },
  side: { width: 72, alignItems: 'center', gap: 4, paddingVertical: 6 },
  sideText: { color: colors.cream, fontSize: 12 },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.cream },
  close: { position: 'absolute', left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(15,9,10,0.7)', alignItems: 'center', justifyContent: 'center' },
  unsupported: { position: 'absolute', top: 120, alignSelf: 'center' },
});
