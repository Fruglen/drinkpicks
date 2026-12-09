# Brand photo sources

Every bottle and bar photo on the site is listed in `src/brand-photos.json` (brand, photographer, Unsplash page).
All come from Unsplash under the Unsplash License (free for commercial use, no permission needed; credit given on /credits anyway).
Images are loaded from images.unsplash.com with crop parameters, so nothing is copied into this repo.

To swap a photo (for example if a brand asks, or sends official art with written permission):
1. Change that entry's `img`, `by`, `profile` and `page` in `src/brand-photos.json` (keep the `key`).
2. `node src/build.mjs`, commit, push, redeploy.
To remove a brand, delete its entry and its `{{u:key:...}}` uses in `src/pages` and `src/parts`.

Brand names and marks belong to their owners; the footer and /credits say no endorsement is implied.
