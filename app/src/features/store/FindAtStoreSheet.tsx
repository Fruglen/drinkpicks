import { InfoRow, Group } from '@/design/components/Rows';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { FIND_AT_A_STORE, FIND_STORES, findAtStore } from '@/lib/findAtStore';
import { ID_LINE, NO_SALE_LINE } from '@/lib/links';

/** Pick a store for one bottle. Open while `name` is set. Each row leaves the app for the store's own site. */
export function FindAtStoreSheet({ name, where, onClose }: { name: string | null; where: 'restock' | 'invite'; onClose: () => void }) {
  const go = async (s: (typeof FIND_STORES)[number]) => {
    if (!name) return;
    onClose();
    if (!(await findAtStore(s.id, name, where))) toast(`${s.name} didn't open. Try again.`, 'warn');
  };
  return (
    <Sheet visible={!!name} onClose={onClose} title={FIND_AT_A_STORE}>
      <Text variant="body">{name ?? ''}</Text>
      <Group>
        {FIND_STORES.map((s, i) => (
          <InfoRow key={s.id} label={s.name} value={s.line} valueColor={colors.dust} last={i === FIND_STORES.length - 1} onPress={() => void go(s)} />
        ))}
      </Group>
      <Text variant="caption">{`${NO_SALE_LINE} ${ID_LINE}`}</Text>
    </Sheet>
  );
}
