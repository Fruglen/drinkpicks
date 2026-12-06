// The person's own photo of a bottle, kept on the phone as that bottle's picture.
// Photos live in the app's Documents folder and are never uploaded or shared.
// A bar item stores "photo:<file name>" (not a full path: iOS can move the app's folder on update).
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { randomString } from './random';

const PREFIX = 'photo:';
const dir = () => new Directory(Paths.document, 'bottle-photos');

export const isBottlePhoto = (key: string | null | undefined): key is string => !!key && key.startsWith(PREFIX);

/** The file uri for a kept photo, or null if the file is gone. */
export function bottlePhotoUri(key: string): string | null {
  try {
    const f = new File(dir(), key.slice(PREFIX.length));
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

/**
 * Keeps a photo the person just took (or picked) as a bottle's picture. Returns the key to store.
 * `fromCamera` photos are cut to the frame the camera showed. The small copy is made after the
 * bottle is saved, so a slow phone never holds up adding the bottle.
 */
export async function keepBottlePhoto(tempUri: string, fromCamera: boolean): Promise<string | null> {
  try {
    const d = dir();
    if (!d.exists) d.create({ intermediates: true });
    const name = `${Date.now().toString(36)}-${randomString(6).toLowerCase()}.jpg`;
    const target = new File(d, name);
    await new File(tempUri).copy(target);
    void shrink(target, fromCamera);
    return PREFIX + name;
  } catch {
    return null;
  }
}

/** Cuts the photo to the bottle and makes it small (about 700 px wide). Keeps the original if this fails. */
async function shrink(file: File, fromCamera: boolean) {
  try {
    const full = await ImageManipulator.manipulate(file.uri).renderAsync();
    const { width: w, height: h } = full;
    let ctx = ImageManipulator.manipulate(full);
    if (fromCamera && h > w) {
      // The camera's frame sits in the middle, a little above centre. Keep a generous box around it.
      const cw = Math.round(w * 0.6);
      const ch = Math.round(h * 0.62);
      ctx = ctx.crop({ originX: Math.round((w - cw) / 2), originY: Math.round(h * 0.14), width: cw, height: ch });
    }
    const small = await ctx.resize({ width: 700 }).renderAsync();
    const saved = await small.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    await new File(saved.uri).move(file, { overwrite: true });
  } catch {
    // The full-size copy still works as the picture.
  }
}

/** Deletes one kept photo. */
export function forgetBottlePhoto(key: string | null | undefined) {
  if (!isBottlePhoto(key)) return;
  try {
    const f = new File(dir(), key.slice(PREFIX.length));
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

/** Deletes every kept photo (Delete all my data). */
export function forgetAllBottlePhotos() {
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {
    // Nothing to delete.
  }
}
