// A drinks menu for the party: print it, put it on the bar, or show it on a screen.
// Shared as a picture; the iPhone share sheet has Print.
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { Button } from '@/design/components/Button';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { successHaptic } from '@/lib/feel';
import { dayDate } from '@/lib/format';
import { menuSections } from '@/lib/menu-card';

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  dateTime: string;
  host: string | null;
  items: { name: string; category: string | null }[];
};

export function MenuCardSheet({ visible, onClose, title, dateTime, host, items }: Props) {
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const sections = menuSections(items);

  async function share() {
    if (!card.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, width: 1200, height: 1600 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Print or share the menu', UTI: 'public.png' });
        successHaptic();
      } else toast('Sharing is not available on this phone.', 'warn');
    } catch {
      toast('Could not make the menu. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Menu card">
      {sections.length ? (
        <>
          <View ref={card} collapsable={false} style={styles.card} accessible accessibilityLabel={`Menu for ${title}. ${sections.map((s) => `${s.title}: ${s.names.join(', ')}`).join('. ')}`}>
            <View style={styles.frame}>
              <Text style={styles.over}>{host ? `${host.split(/\s+/)[0]}'s bar` : 'Tonight’s bar'}</Text>
              <Text style={styles.title} numberOfLines={2} adjustsFontSizeToFit>{title}</Text>
              <Text style={styles.date}>{dayDate(dateTime)}</Text>
              <View style={styles.rule} />
              <View style={styles.sections}>
                {sections.map((s) => (
                  <View key={s.title} style={{ gap: 4, alignItems: 'center' }}>
                    <Text style={styles.head}>{s.title.toUpperCase()}</Text>
                    {s.names.slice(0, 8).map((n) => (
                      <Text key={n} style={styles.name} numberOfLines={1}>{n}</Text>
                    ))}
                    {s.names.length > 8 ? <Text style={styles.more}>{`and ${s.names.length - 8} more`}</Text> : null}
                  </View>
                ))}
              </View>
              <View style={{ flex: 1 }} />
              <Text style={styles.foot}>Please drink responsibly. Plan a ride home.</Text>
            </View>
          </View>
          <Button label="Print or share" icon="share" onPress={share} loading={busy} />
          <Text variant="caption">Tap Print in the share sheet, or send it to a TV or tablet. Mixers and garnish stay off the menu.</Text>
        </>
      ) : (
        <Text variant="secondary">Add drinks to the list first. The menu card shows them for your guests.</Text>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: 3 / 4, backgroundColor: colors.ink, padding: 14 },
  frame: { flex: 1, borderWidth: 1.5, borderColor: colors.brass, borderRadius: 6, padding: 18, alignItems: 'center', gap: 6 },
  over: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 2, color: colors.brass, textTransform: 'uppercase' },
  title: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 34, color: colors.cream, textAlign: 'center' },
  date: { fontFamily: fonts.medium, fontSize: 12, color: colors.mist },
  rule: { width: 48, height: 1.5, backgroundColor: colors.brass, marginVertical: 8 },
  sections: { gap: 14, alignSelf: 'stretch' },
  head: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2, color: colors.brass },
  name: { fontFamily: fonts.serif, fontSize: 17, color: colors.cream, textAlign: 'center' },
  more: { fontFamily: fonts.regular, fontSize: 12, color: colors.mist },
  foot: { fontFamily: fonts.regular, fontSize: 10, color: colors.mist, textAlign: 'center' },
});
