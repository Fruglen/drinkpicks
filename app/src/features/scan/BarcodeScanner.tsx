import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Linking, Modal, StyleSheet, View } from 'react-native';
import { MODAL_ORIENTATIONS } from '@/design/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/design/components/Button';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';

/** Full-screen barcode scanner. Calls onCode once per open. */
export function BarcodeScanner({ visible, onClose, onCode }: { visible: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const insets = useSafeAreaInsets();
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);
  return (
    <Modal visible={visible} animationType="slide" onShow={() => { done.current = false; }} onRequestClose={onClose} presentationStyle="fullScreen" supportedOrientations={[...MODAL_ORIENTATIONS]}>
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={({ data }) => {
              if (done.current) return;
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
            <Button kind="ghost" label="Type the name instead" onPress={onClose} />
          </View>
        )}
        {permission?.granted ? (
          <View style={styles.frameWrap} pointerEvents="none">
            <View style={styles.frame} />
            <Text style={styles.hint}>Line up the barcode inside the frame</Text>
          </View>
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
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 16 },
  frame: { width: 280, height: 160, borderRadius: 18, borderWidth: 2, borderColor: colors.brass },
  hint: { color: colors.cream, fontSize: 15, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  close: { position: 'absolute', left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(15,9,10,0.7)', alignItems: 'center', justifyContent: 'center' },
});
