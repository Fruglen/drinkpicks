import { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MODAL_ORIENTATIONS, useLayout } from '../layout';
import { colors } from '../tokens';
import { Text } from './Text';

/** Bottom sheet built on Modal (no extra native deps). On wide windows (iPad) it is a centered card, like a form sheet. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  return (
    <Modal visible={visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} supportedOrientations={[...MODAL_ORIENTATIONS]}>
      <KeyboardAvoidingView behavior="padding" style={[styles.flex, wide && styles.center]}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={wide ? styles.card : [styles.sheet, { paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
          {wide ? null : <View style={styles.handle} />}
          {title ? <Text variant="h2" accessibilityRole="header">{title}</Text> : null}
          <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 540, maxHeight: '85%', backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.raised, padding: 24, gap: 14 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,4,5,0.6)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.raised, padding: 20, gap: 14, maxHeight: '85%' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginTop: -8 },
});
