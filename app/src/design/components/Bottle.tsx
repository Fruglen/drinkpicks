import { StyleSheet, View } from 'react-native';
import { bottlePhoto } from '@/data/images';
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
  const src = bottlePhoto(bottle.imageUri, bottle.name);
  return (
    <Press onPress={onPress} disabled={!onPress} accessibilityLabel={bottleA11yLabel(bottle.name, bottle.category, level, bottle.packSize)} accessibilityHint={onPress ? hint : undefined} style={{ width }}>
      <View style={styles.photo}>
        {src ? <BottlePhoto source={src} height={132} empty={isEmpty(level)} /> : <NoPhoto />}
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

/** When there is no real photo of the bottle yet: never a drawn bottle, just a prompt to add one. */
export function NoPhoto({ height = 132, onPress }: { height?: number; onPress?: () => void }) {
  const big = height >= 110;
  const body = (
    <View style={[styles.noPhoto, { height }]}>
      <Icon name="camera" size={big ? 30 : 20} color={colors.brass} strokeWidth={1.6} />
      {big ? <Text style={styles.noPhotoText}>Add a photo</Text> : null}
    </View>
  );
  return onPress ? (
    <Press onPress={onPress} accessibilityLabel="Add a photo of this bottle" accessibilityHint="Opens the camera">
      {body}
    </Press>
  ) : (
    body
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
export function BottleThumb({ imageUri, name, level = 1, w = 48, h = 64 }: { imageUri?: string | null; name?: string | null; level?: number; w?: number; h?: number }) {
  const src = bottlePhoto(imageUri, name);
  return (
    <BackWall style={{ width: w, height: h, justifyContent: 'flex-end', alignItems: 'center' }} radius={10}>
      {src ? (
        <BottlePhoto source={src} height={h - 6} empty={isEmpty(level)} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center' }} accessibilityLabel="No photo yet">
          <Icon name="camera" size={Math.min(w, h) * 0.42} color={colors.brass} strokeWidth={1.4} />
        </View>
      )}
    </BackWall>
  );
}

const styles = StyleSheet.create({
  wall: { marginHorizontal: -20, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#25191B' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22 },
  photo: { height: 138, justifyContent: 'flex-end', paddingHorizontal: 4 },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(201,160,80,0.45)', borderRadius: 12, marginHorizontal: 6 },
  noPhotoText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.brass },
  badge: { position: 'absolute', top: 2, right: 4 },
  meta: { gap: 4, paddingTop: 8, paddingHorizontal: 6 },
  name: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 15, minHeight: 30, color: colors.cream },
  status: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15 },
});
