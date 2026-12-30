// A photo leaves the phone only as a fresh copy. iPhone photos carry hidden details, such as where
// they were taken. The photo picker passes some kinds (HEIC, WebP) through untouched, so the pixels
// are drawn again and saved as a new JPEG, which holds none of those details.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Longest side of an uploaded photo. Sharp on any phone, and well under the server's 10 MB limit. */
export const MAX_SIDE = 2048;

/**
 * Makes a copy of a photo without its hidden details and returns where the copy is.
 * Throws when the photo can't be read: the original must never be uploaded instead.
 */
export async function cleanPhoto(uri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
  const copy = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return copy.uri;
}
