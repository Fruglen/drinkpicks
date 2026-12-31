// "Make it 3D" (Glen, December 31): a drink with no 3D bottle yet can get one from the person's own photo.
// The phone reads the label, lifts the bottle off its background and sends only the bottle. The worker
// (tools/bottle-art) checks the label again and renders it, then everyone with that bottle sees it.
import { File } from 'expo-file-system';
import { Image } from 'react-native';
import DrinkpicksExtras from '../../modules/drinkpicks-extras';
import { brandBottleFor } from '@/data/brand-bottles';
import { artKey, keepOwnCutout, type RemoteArt } from '@/data/remote-bottles';
import { scoreBottle, tokens } from './label-match';
import { supabase } from './supabase';

export type Make3DResult = 'sent' | 'made' | 'wrong_label' | 'no_bottle' | 'not_straight' | 'offline';

export const MAKE_3D_MESSAGE: Record<Make3DResult, string> = {
  sent: 'Thank you. Your bottle is on your shelf, and the 3D one is usually ready in a few hours.',
  made: 'Good news: this bottle is already being made in 3D.',
  wrong_label: "We couldn't read this bottle's name on the label. Turn the front label to the camera and try again.",
  no_bottle: "We couldn't find a bottle in that photo. Stand it on its own with some space around it.",
  not_straight: 'Get the whole bottle in the photo, standing up and straight on.',
  offline: "That didn't send. Check your connection and try again.",
};

/** Can this phone cut a bottle out? (iPhone, iOS 17 or later; not the simulator.) */
export const canMake3D = () => typeof DrinkpicksExtras?.cutOutBottle === 'function';

/** Offer it when nothing real can be shown and nothing is on its way. */
export function offersMake3D(name: string, art: RemoteArt | undefined): boolean {
  return !brandBottleFor(name) && !!artKey(name) && art?.status === 'not_found';
}

/** The whole bottle, upright: the same limits as the worker. */
export const bottleShape = (w: number, h: number) => w > 0 && h / w >= 1.7 && h / w <= 7 && h >= 500;

/** Does the label say this bottle's name? */
export function labelSays(lines: string[], name: string): boolean {
  const words = lines.flatMap(tokens);
  const all = [...words, ...words.slice(1).map((w, i) => words[i] + w)];
  const first = tokens(name)[0];
  return scoreBottle(all, { name, brand: first ?? null }) > 0;
}

const sizeOf = (uri: string) => new Promise<{ w: number; h: number }>((res, rej) => Image.getSize(uri, (w, h) => res({ w, h }), rej));

export async function make3D(b: { name: string; category?: string | null; sizeMl?: number | null }, shot: { uri: string; lines: string[] }): Promise<Make3DResult> {
  const key = artKey(b.name);
  if (!key || !labelSays(shot.lines, b.name)) return 'wrong_label';
  const cut = await DrinkpicksExtras?.cutOutBottle?.(shot.uri).catch(() => null);
  if (!cut) return 'no_bottle';
  const file = new File(cut);
  try {
    const { w, h } = await sizeOf(cut);
    if (!bottleShape(w, h)) return 'not_straight';
    const png = await file.base64();
    const sb = supabase();
    if (!sb) return 'offline';
    const { data, error } = await sb.rpc('send_bottle_photo', { p_key: key, p_name: b.name.slice(0, 120), p_category: b.category ?? null, p_size_ml: b.sizeMl ?? null, p_photo: png });
    if (error || typeof data !== 'string') return 'offline';
    if (data !== 'pending') return 'made';
    await keepOwnCutout(b.name, png);
    return 'sent';
  } catch {
    return 'offline';
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      // Temporary files are cleared by iOS anyway.
    }
  }
}

/** "Wrong picture": tells us a 3D bottle made from someone's photo is not this bottle. */
export async function reportArt(name: string): Promise<boolean> {
  const sb = supabase();
  const key = artKey(name);
  if (!sb || !key) return false;
  const { data, error } = await sb.rpc('report_bottle_art', { p_key: key });
  return !error && data === true;
}
