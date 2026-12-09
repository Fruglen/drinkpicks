// Brand bottle pictures for the 3D bar. The bar draws inside a WebView that cannot read the app's
// files, so the app hands each bundled picture over as a data URL (a see-through WebP, so the
// bottle's outline comes with it). Each one is read once and kept in memory.
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

const memory = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

async function read(image: number): Promise<string | null> {
  const asset = Asset.fromModule(image);
  if (!asset.localUri) await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) return null;
  return `data:image/webp;base64,${await new File(uri).base64()}`;
}

/** The brand bottle picture (a bundled image) as a data URL for the bar, or null if it cannot be read. */
export function brandPictureData(slug: string, image: number): Promise<string | null> {
  const hit = memory.get(slug);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(slug);
  if (!p) {
    p = read(image)
      .then((data) => {
        if (data) memory.set(slug, data);
        return data;
      })
      .catch(() => null)
      .finally(() => pending.delete(slug));
    pending.set(slug, p);
  }
  return p;
}
