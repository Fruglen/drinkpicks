// Bottle photos people took in builds before 20 were kept on the phone as the bottle's picture.
// Drinkpicks no longer keeps or shows them (Glen, December 9: a photo only identifies the bottle; the
// bar shows the brand's own bottle). This deletes any that are left: at app start and on Delete all my data.
import { Directory, Paths } from 'expo-file-system';

/** Deletes every bottle photo kept by an older version. */
export function forgetAllBottlePhotos() {
  try {
    const d = new Directory(Paths.document, 'bottle-photos');
    if (d.exists) d.delete();
  } catch {
    // Nothing to delete.
  }
}
