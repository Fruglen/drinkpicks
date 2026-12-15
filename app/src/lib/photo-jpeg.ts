import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Re-saves a picked photo as a real JPEG before it is uploaded.
 * iPhone photos are often HEIC, which browsers (the guest invite page) cannot show, and the
 * uploads below are labeled image/jpeg. Rendering through the manipulator also bakes in the
 * photo's rotation and caps very large photos at 2048 px on the long side.
 * Falls back to the original file if the conversion fails, so an upload is never blocked by it.
 */
export async function toJpeg(uri: string, compress = 0.8): Promise<string> {
  try {
    const ctx = ImageManipulator.manipulate(uri, { maxWidth: 2048, maxHeight: 2048 });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress });
    return out.uri;
  } catch {
    return uri;
  }
}
