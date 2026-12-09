// Real bottle photos for the 3D bar. The bar draws inside a WebView that cannot read the phone's
// files or (for most photo hosts) other websites' pictures, so the app hands each photo over as
// a small JPEG data URL. Each one is made once and kept in the cache folder.
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const dir = () => new Directory(Paths.cache, 'bar3d-photos');
const memory = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

/** A short, file-safe name for a photo address. */
export function photoId(uri: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < uri.length; i++) {
    const c = uri.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

async function make(uri: string, id: string): Promise<string | null> {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  const kept = new File(d, `${id}.jpg`);
  if (!kept.exists) {
    let local = uri;
    let temp: File | null = null;
    if (/^https?:/.test(uri)) {
      temp = new File(d, `${id}.download`);
      if (temp.exists) temp.delete();
      const got = await File.downloadFileAsync(uri, temp);
      local = got.uri;
    }
    try {
      // 512 pixels tall is plenty for a bottle a few centimetres high on the screen.
      const img = await ImageManipulator.manipulate(local).resize({ height: 512 }).renderAsync();
      const saved = await img.saveAsync({ compress: 0.86, format: SaveFormat.JPEG });
      await new File(saved.uri).move(kept, { overwrite: true });
    } finally {
      if (temp?.exists) temp.delete();
    }
  }
  return `data:image/jpeg;base64,${await kept.base64()}`;
}

/** The photo as a data URL for the bar, or null when it cannot be loaded (offline, gone). */
export function photoData(uri: string): Promise<string | null> {
  const id = photoId(uri);
  const hit = memory.get(id);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(id);
  if (!p) {
    p = make(uri, id)
      .then((data) => {
        if (data) memory.set(id, data);
        return data;
      })
      .catch(() => null)
      .finally(() => pending.delete(id));
    pending.set(id, p);
  }
  return p;
}
