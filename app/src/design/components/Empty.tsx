import { StyleSheet, View } from 'react-native';
import { colors } from '../tokens';
import { Button } from './Button';
import { Icon, IconName } from './Icon';
import { BackWall, ShelfStrip } from './LitShelf';
import { Text } from './Text';

/** Empty state in the house style: an empty lit shelf with one line and an action. */
export function EmptyShelf({ title, body, action, onAction, icon = 'bottle' }: { title: string; body?: string; action?: string; onAction?: () => void; icon?: IconName }) {
  return (
    <View style={{ gap: 14 }}>
      <BackWall style={styles.wall} radius={16}>
        <View style={styles.center}>
          <Icon name={icon} size={40} color={colors.dust} strokeWidth={1.4} />
        </View>
        <ShelfStrip />
      </BackWall>
      <View style={{ gap: 4, alignItems: 'center' }}>
        <Text variant="h3" style={{ textAlign: 'center' }}>{title}</Text>
        {body ? <Text variant="secondary" style={{ textAlign: 'center' }}>{body}</Text> : null}
      </View>
      {action && onAction ? <Button label={action} onPress={onAction} /> : null}
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Icon name="info" size={20} color={colors.wineRose} />
      <Text variant="bodySm" style={{ flex: 1 }}>{message}</Text>
      {onRetry ? <Button label="Try again" kind="secondary" small onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { height: 150, justifyContent: 'flex-end', borderWidth: 1, borderColor: '#25191B' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxbloodDark },
});
