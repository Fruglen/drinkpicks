import { StyleSheet, View } from 'react-native';
import { imageFor, kindPhoto } from '@/data/images';
import { bottleA11yLabel, clampLevel, isEmpty, LOW, statusText } from '@/lib/levels';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { LiquidLine } from './LiquidLine';
import { BackWall, BottlePhoto, ShelfStrip } from './LitShelf';
import { Press } from './Press';
import { Text } from './Text';

export type TileBottle = { id: string; name: string; category: string; level: number; imageUri?: string | null; packSize?: number | null };

/** A bottle standing on the lit shelf, with its liquid line and status. */
export function BottleTile({ bottle, onPress, width, badge, hint = 'Opens the bottle' }: { bottle: TileBottle; onPress?: () => void; width: number; badge?: React.ReactNode; hint?: string }) {
  const level = clampLevel(bottle.level);
  const low = level < LOW;
  const src = imageFor(bottle.imageUri, bottle.category);
  return (
    <Press onPress={onPress} disabled={!onPress} accessibilityLabel={bottleA11yLabel(bottle.name, bottle.category, level, bottle.packSize)} accessibilityHint={onPress ? hint : undefined} style={{ width }}>
      <View style={styles.photo}>
        {src ? <BottlePhoto source={src} height={132} empty={isEmpty(level)} fallback={kindPhoto(bottle.category)} /> : <Silhouette empty={isEmpty(level)} />}
        {badge ? <View style={styles.badge}>{badge}</View> : null}
      </View>
      <ShelfStrip />
      <View style={styles.meta}>
        <Text style={styles.name} numberOfLines={2}>{bottle.name}</Text>
        <LiquidLine level={level} />
        <Text style={[styles.status, { color: low ? colors.wineRose : colors.mist }]}>{statusText(level, bottle.packSize)}</Text>
      </View>
    </Press>
  );
}

/** When no photo is known: brass line bottle. */
export function Silhouette({ empty, size = 96 }: { empty?: boolean; size?: number }) {
  return (
    <View style={{ height: 132, alignItems: 'center', justifyContent: 'flex-end', opacity: empty ? 0.38 : 0.85 }}>
      <Icon name="bottle" size={size} color={colors.brass} strokeWidth={1.1} />
    </View>
  );
}

/** The lit shelf: 4 bottles per row on walnut strips over the oxblood-lit back wall. */
export function ShelfGrid({ bottles, onPress, width, columns = 4, badgeFor, hint }: { bottles: TileBottle[]; onPress?: (b: TileBottle) => void; width: number; columns?: number; badgeFor?: (b: TileBottle) => React.ReactNode; hint?: string }) {
  const inner = width - 24;
  const tileW = Math.floor(inner / columns);
  return (
    <BackWall style={styles.wall}>
      <View style={styles.grid}>
        {bottles.map((b) => (
          <BottleTile key={b.id} bottle={b} width={tileW} onPress={onPress ? () => onPress(b) : undefined} badge={badgeFor?.(b)} hint={hint} />
        ))}
      </View>
    </BackWall>
  );
}

/** Small bottle thumbnail on a lit back wall (Refill soon, Picks AI card, lists). */
export function BottleThumb({ imageUri, category, level = 1, w = 48, h = 64 }: { imageUri?: string | null; category?: string | null; level?: number; w?: number; h?: number }) {
  const src = imageFor(imageUri, category ?? undefined);
  return (
    <BackWall style={{ width: w, height: h, justifyContent: 'flex-end', alignItems: 'center' }} radius={10}>
      {src ? (
        <BottlePhoto source={src} height={h - 6} empty={isEmpty(level)} fallback={kindPhoto(category)} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Icon name="bottle" size={Math.min(w, h) * 0.6} color={colors.brass} strokeWidth={1.4} />
        </View>
      )}
    </BackWall>
  );
}

const styles = StyleSheet.create({
  wall: { marginHorizontal: -20, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#25191B' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22 },
  photo: { height: 138, justifyContent: 'flex-end', paddingHorizontal: 4 },
  badge: { position: 'absolute', top: 2, right: 4 },
  meta: { gap: 4, paddingTop: 8, paddingHorizontal: 6 },
  name: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 15, minHeight: 30, color: colors.cream },
  status: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15 },
});
