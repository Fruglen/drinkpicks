// 3D bottles made on request (Glen, December 20). A bottle with no brand picture in the app is asked
// for once (request_bottle_art). A worker (tools/bottle-art) finds a real front photo of that exact
// bottle, renders it in 3D and stores it in the bottle_art table, usually within an hour or two.
// Every phone whose bar has that bottle then gets the picture and keeps a copy. Until then the bottle
// is a name plate marked as on its way; if no clean real photo is found it stays a name plate.
import { File, Paths } from 'expo-file-system';
import { brandBottleFor, canonical } from './brand-bottles';
import { supabase } from '@/lib/supabase';

export type ArtStatus = 'pending' | 'working' | 'done' | 'not_found';
export type RemoteArt = { status: ArtStatus; h?: number; n?: number; d?: number; /** data URL of the see-through picture */ data?: string; /** made from a person's photo: can be reported */ fromPhoto?: boolean; /** why the last try did not work */ note?: string | null; /** this phone's own cut-out, until the 3D bottle is ready */ mine?: boolean };
export type ArtAsk = { name: string; category?: string | null; sizeMl?: number | null };

/** The key the worker and every phone use for a bottle name, or null when the name is too odd to ask about. */
export function artKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const k = canonical(name);
  return /^[a-z0-9]+( [a-z0-9]+){0,11}$/.test(k) && k.length <= 80 ? k : null;
}

const memory = new Map<string, RemoteArt>();
const asked = new Set<string>();
const fileFor = (key: string) => new File(Paths.document, `bottle-art-${key.replace(/ /g, '-')}.json`);

async function fromDisk(key: string): Promise<RemoteArt | null> {
  try {
    const f = fileFor(key);
    if (!f.exists) return null;
    const art = JSON.parse(await f.text()) as RemoteArt;
    return art.status === 'done' && /^data:image\/(webp|png);base64,/.test(art.data ?? '') ? art : null;
  } catch {
    return null;
  }
}

async function toDisk(key: string, art: RemoteArt) {
  try {
    await fileFor(key).write(JSON.stringify(art));
  } catch {
    // A copy on the phone only saves a download next time.
  }
}

type Row = { key: string; status: ArtStatus; h: number | null; n: number | null; d: number | null; note?: string | null; from_photo?: boolean };

/**
 * The made-on-request 3D bottle for each bottle that has no brand picture in the app, by artKey.
 * Asks for the ones nobody has asked for yet. Empty when offline or without Supabase.
 */
export async function remoteArtFor(bottles: readonly ArtAsk[]): Promise<Record<string, RemoteArt>> {
  const want = new Map<string, ArtAsk>();
  for (const b of bottles) {
    if (brandBottleFor(b.name)) continue;
    const k = artKey(b.name);
    if (k && !want.has(k)) want.set(k, b);
  }
  const out: Record<string, RemoteArt> = {};
  const open: string[] = [];
  for (const k of want.keys()) {
    const known = memory.get(k) ?? (await fromDisk(k));
    if (known?.status === 'done') {
      memory.set(k, known);
      out[k] = known;
    }
    // Their own cut-out shows at once, and the finished 3D bottle replaces it.
    if (known?.status !== 'done' || known.mine) open.push(k);
  }
  const sb = supabase();
  if (!sb || !open.length) return out;
  try {
    for (let i = 0; i < open.length; i += 50) {
      const keys = open.slice(i, i + 50);
      const { data, error } = await sb.from('bottle_art').select('key,status,h,n,d,note,from_photo').in('key', keys);
      // Before the bottle_photo migration the last two are not there.
      const old = error ? await sb.from('bottle_art').select('key,status,h,n,d').in('key', keys) : null;
      if (old?.error) return out;
      const rows = new Map(((old?.data ?? data ?? []) as Row[]).map((r) => [r.key, r]));
      const done = keys.filter((k) => rows.get(k)?.status === 'done');
      for (let j = 0; j < done.length; j += 5) {
        const { data: imgs } = await sb.from('bottle_art').select('key,image_webp').in('key', done.slice(j, j + 5));
        for (const r of (imgs ?? []) as { key: string; image_webp: string | null }[]) {
          const row = rows.get(r.key);
          if (!row || !r.image_webp) continue;
          const art: RemoteArt = { status: 'done', h: row.h ?? 0.3, n: row.n ?? 2, d: row.d ?? 1, data: `data:image/webp;base64,${r.image_webp}`, ...(row.from_photo ? { fromPhoto: true } : {}) };
          memory.set(r.key, art);
          out[r.key] = art;
          void toDisk(r.key, art);
        }
      }
      for (const k of keys) {
        if (out[k] && !out[k].mine) continue;
        const row = rows.get(k);
        let status: ArtStatus | null = row?.status ?? null;
        // Ask once a session: for a new bottle, and for one not found before (it is looked for again after a week).
        if ((!row || row.status === 'not_found') && !asked.has(k)) {
          asked.add(k);
          const b = want.get(k)!;
          const { data: s } = await sb.rpc('request_bottle_art', { p_key: k, p_name: b.name.slice(0, 120), p_category: b.category ?? null, p_size_ml: b.sizeMl ?? null });
          if (typeof s === 'string') status = s as ArtStatus;
        }
        if (out[k]?.mine) continue;
        if (status) {
          out[k] = { status, ...(row?.note ? { note: row.note } : {}) };
          memory.set(k, out[k]);
        }
      }
    }
  } catch {
    // Offline: the bottles stay name plates for now.
  }
  return out;
}

/** True while a 3D bottle is being made for this bottle. */
export const artOnItsWay = (a: RemoteArt | undefined) => a?.status === 'pending' || a?.status === 'working';

/** Keeps this phone's own cut-out as the bottle until the finished 3D bottle arrives. `png` is base64. */
export async function keepOwnCutout(name: string, png: string, heightM = 0.3) {
  const k = artKey(name);
  if (!k) return;
  const art: RemoteArt = { status: 'done', h: heightM, n: 2, d: 1, data: `data:image/png;base64,${png}`, mine: true };
  memory.set(k, art);
  await toDisk(k, art);
}

/** Takes a wrong picture off this phone. */
export function forgetArt(name: string) {
  const k = artKey(name);
  if (!k) return;
  memory.delete(k);
  try {
    const f = fileFor(k);
    if (f.exists) f.delete();
  } catch {
    // It is replaced on the next download.
  }
}

/** For tests. */
export function resetRemoteArt() {
  memory.clear();
  asked.clear();
}
