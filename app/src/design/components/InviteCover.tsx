import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { sceneImages } from '@/data/images';
import { time, weekday, shortDate } from '@/lib/format';
import type { CoverKind } from '@/lib/invites';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Text } from './Text';

/** The built-in backgrounds. "upload" uses the host's own photo. */
export const COVER_IMAGES = { party: sceneImages.party, bar: sceneImages.barCabinet } as const;

/** The Colors backgrounds: a deep glow from the top. Same ids and colors as the web invite. */
export const COVER_COLORS = {
  wine: ['#6B1A26', '#2A1216'],
  brass: ['#8A6B3A', '#2A1E12'],
  sage: ['#46604A', '#16201A'],
  night: ['#26304A', '#10131D'],
  rose: ['#7A3B4E', '#24121A'],
  ink: ['#3A2A2E', '#140D0F'],
} as const;
export type CoverColor = keyof typeof COVER_COLORS;
export const isCoverColor = (v: string | null | undefined): v is CoverColor => !!v && v in COVER_COLORS;

/**
 * The top of an invite: a full-bleed photo (or the plain Classic card) with the title, day and place.
 * Text sits on a dark fade so it stays readable on any photo.
 */
export function InviteCover({
  cover,
  photoUri,
  value,
  canceled,
  title,
  startsAt,
  place,
  overline = "You're invited",
  height = 360,
}: {
  cover: CoverKind;
  photoUri?: string | null;
  /** For 'color' a palette id, for 'emoji' the emoji. */
  value?: string | null;
  canceled?: boolean;
  title: string;
  startsAt: string;
  place?: string;
  overline?: string;
  height?: number;
}) {
  const classic = cover === 'classic' || (cover === 'upload' && !photoUri) || (cover === 'color' && !isCoverColor(value));
  const source = cover === 'upload' ? (photoUri ? { uri: photoUri } : null) : cover === 'party' || cover === 'bar' ? COVER_IMAGES[cover] : null;
  const glow = cover === 'color' && isCoverColor(value) ? COVER_COLORS[value] : null;
  const emoji = cover === 'emoji' ? (value || '🥂') : null;
  const when = `${weekday(startsAt)}, ${shortDate(startsAt)} · ${time(startsAt)}`;
  return (
    <View
      style={[styles.wrap, { height }, classic && styles.classic]}
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${overline}. ${title}. ${when}.${place ? ` ${place}.` : ''}`}
    >
      {source ? <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
      {glow ? <LinearGradient colors={[glow[0], glow[1], colors.deepInk]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} /> : null}
      {emoji ? (
        <Text style={styles.emoji} maxFontSizeMultiplier={1} accessible={false} numberOfLines={8}>
          {Array(36).fill(emoji).join('  ')}
        </Text>
      ) : null}
      {source ? <LinearGradient colors={['rgba(13,8,9,0)', 'rgba(13,8,9,0.55)', 'rgba(13,8,9,0.96)']} locations={[0.25, 0.6, 1]} style={StyleSheet.absoluteFill} /> : null}
      <View style={[styles.text, classic && styles.textClassic]}>
        <Text variant="overline" style={{ color: colors.brass }}>
          {overline}
        </Text>
        <Text style={[styles.title, classic && { textAlign: 'center' }, canceled && styles.struck]} maxFontSizeMultiplier={1.3} numberOfLines={3}>
          {title || 'Your party'}
        </Text>
        <Text variant="bodySm" style={{ color: colors.champagne, textAlign: classic ? 'center' : 'left' }}>
          {when}
        </Text>
        {place ? (
          <Text variant="caption" style={{ color: colors.heroSub, textAlign: classic ? 'center' : 'left' }} numberOfLines={1}>
            {place}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 20, overflow: 'hidden', backgroundColor: colors.deepInk, justifyContent: 'flex-end' },
  classic: { backgroundColor: colors.oxbloodDark, borderWidth: 1, borderColor: colors.brass, justifyContent: 'center' },
  text: { padding: 20, gap: 6 },
  textClassic: { alignItems: 'center' },
  title: { fontFamily: fonts.serif, fontSize: 38, lineHeight: 42, color: colors.cream },
  struck: { textDecorationLine: 'line-through', opacity: 0.7 },
  emoji: { position: 'absolute', top: 8, left: 8, right: 8, fontSize: 30, lineHeight: 52, opacity: 0.35, textAlign: 'center' },
});
