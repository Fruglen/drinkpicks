import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, StyleSheet, View } from 'react-native';
import { MODAL_ORIENTATIONS } from '@/design/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/design/components/Button';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';

/** Seconds without a read before we offer help. */
const HELP_AFTER_MS = 8000;

/**
 * Full-screen barcode scanner. Calls onCode once per open.
 * Bars are dark and bottles are curved and shiny, so there is a light, a tip on distance,
 * and after a few seconds without a read, a way to type the name instead.
 */
export function BarcodeScanner({ visible, onClose, onCode, onTypeName }: { visible: boolean; onClose: () => void; onCode: (code: string) => void; onTypeName?: () => void }) {
  const insets = useSafeAreaInsets();
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);
  const [torch, setTorch] = useState(false);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (!visible || !permission?.granted) return;
    const t = setTimeout(() => setStuck(true), HELP_AFTER_MS);
    return () => clearTimeout(t);
  }, [visible, permission?.granted]);

  const opened = () => {
    done.current = false;
    setStuck(false);
    setTorch(false);
  };

  return (
    <Modal visible={visible} animationType="slide" onShow={opened} onRequestClose={onClose} presentationStyle="fullScreen" supportedOrientations={[...MODAL_ORIENTATIONS]}>
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={({ data }) => {
              if (done.current || !/^\d{6,14}$/.test(data ?? '')) return;
              done.current = true;
              onCode(data);
            }}
          />
        ) : (
          <View style={styles.ask}>
            <Icon name="barcode" size={48} color={colors.brass} />
            <Text variant="h2" style={{ textAlign: 'center' }}>Scan the barcode on the bottle</Text>
            <Text variant="secondary" style={{ textAlign: 'center' }}>Drinkpicks uses the camera only to read the barcode. Photos are not saved.</Text>
            {permission && !permission.canAskAgain ? (
              <Button label="Open Settings" onPress={() => Linking.openSettings()} />
            ) : (
              <Button label="Allow camera" onPress={request} />
            )}
            <Button kind="ghost" label="Type the name instead" onPress={onTypeName ?? onClose} />
          </View>
        )}
        {permission?.granted ? (
          <>
            <View style={styles.frameWrap} pointerEvents="none">
              <View style={styles.frame} />
              <Text style={styles.hint}>Line up the barcode inside the frame</Text>
              <Text style={styles.sub}>Hold the phone about 6 inches (15 cm) away</Text>
            </View>
            <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
              {stuck ? (
                <View style={styles.help} accessibilityLiveRegion="polite">
                  <Text style={styles.helpText}>Not reading? Turn on the light, tilt the bottle so the barcode isn&apos;t shiny, or type the name.</Text>
                  <Button kind="secondary" label="Type the name instead" onPress={onTypeName ?? onClose} />
                </View>
              ) : null}
              <Press
                onPress={() => setTorch((on) => !on)}
                accessibilityLabel={torch ? 'Turn off the light' : 'Turn on the light'}
                accessibilityState={{ selected: torch }}
                style={[styles.torch, torch && styles.torchOn]}
              >
                <Icon name="flashlight" size={24} color={torch ? colors.deepInk : colors.cream} />
              </Press>
            </View>
          </>
        ) : null}
        <Press onPress={onClose} accessibilityLabel="Close scanner" style={[styles.close, { top: insets.top + 8 }]}>
          <Icon name="close" size={22} color={colors.cream} strokeWidth={2.2} />
        </Press>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.deepInk },
  ask: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12 },
  frame: { width: 280, height: 160, borderRadius: 18, borderWidth: 2, borderColor: colors.brass },
  hint: { color: colors.cream, fontSize: 15, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  sub: { color: colors.champagne, fontSize: 13, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 16, paddingHorizontal: 24 },
  help: { alignSelf: 'stretch', gap: 10, padding: 16, borderRadius: 18, backgroundColor: 'rgba(15,9,10,0.82)' },
  helpText: { color: colors.cream, fontSize: 15, textAlign: 'center' },
  torch: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,9,10,0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  torchOn: { backgroundColor: colors.cream },
  close: { position: 'absolute', left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(15,9,10,0.7)', alignItems: 'center', justifyContent: 'center' },
});
