# Bottles still missing a real photo

Updated December 9, 2026 (build 19).

## How the bar uses photos

1. Each bottle on the 3D bar is built from its real photo. The outline in the photo becomes the bottle's shape. The photo becomes its skin, so the real label shows.
2. The best photo is a clean packshot: the whole bottle, straight on, plain background.
3. If a photo has a busy background, the bottle stands on the shelf as the flat photo instead.
4. If a bottle has no photo, the shelf shows an "Add a photo" card. Nothing is drawn.
5. Anyone can fix their own bottle: open it and tap "Add a photo".

## Why some are missing

Glen OK'd using the brands' own bottle images. Collecting them from brand sites and image search was blocked by this session's safety check. So the photos below are still missing or weak. To fix them, Glen can either:

1. Allow it: add a permission rule so Claude Code can download brand images, then ask again.
2. Or supply the images: put one PNG or JPG per bottle in `design-kit/images/bottles/`, named like the bottle (for example `Don Julio 1942.png`).

## Part 1: catalog bottles with no photo (29 of 112)

These show "Add a photo" on the bar until a photo is added.

- Martell Blue Swift (Cognac)
- D'USSÉ VSOP (Cognac)
- Johnnie Walker Blue (Whiskey)
- Glenlivet 12 (Whiskey)
- Wild Turkey 101 (Whiskey)
- Garrison Brothers Small Batch (Whiskey)
- Balcones Texas Single Malt (Whiskey)
- Hibiki Harmony (Whiskey)
- Don Julio 1942 (Tequila)
- Clase Azul Reposado (Tequila)
- Del Maguey Vida (Mezcal)
- Ketel One (Vodka)
- Cîroc (Vodka)
- Tanqueray London Dry (Gin)
- Beefeater (Gin)
- Aviation (Gin)
- Martini & Rossi Sweet Vermouth (Vermouth)
- Dolin Dry Vermouth (Vermouth)
- La Marca Prosecco (Sparkling)
- Josh Cellars Cabernet (Wine)
- Caymus Cabernet (Wine)
- Meiomi Pinot Noir (Wine)
- Dos Equis Lager (Beer)
- Sierra Nevada Pale Ale (Beer)
- Voodoo Ranger IPA (Beer)
- Bumbu (Rum). The only photos found show a food packet with the same name.
- Pacifico (Beer). The only photos found show a bag of salt with the same name.
- Guinness Draught (Beer). The only photo found is a pack with a store price tag.
- Blue Moon Belgian White (Beer). The only photo found is too dark to read.

## Part 2: catalog bottles with a weak photo (should be replaced)

These show a real photo, but not the bottle the way it looks on a shelf.

- Macallan 12 (the gift box, not the bottle)
- Veuve Clicquot (an orange cooler sleeve)
- Busch Light (the case box)
- Glenfiddich 12 (bottle next to its tube)
- Tullamore D.E.W., Budweiser, Topo Chico Hard Seltzer, Courvoisier VS, Rémy Martin VSOP, Bulleit Bourbon, Hennessy VSOP (label close-ups, not the whole bottle)
- Don Julio Reposado, Disaronno, Absolut, Angel's Envy, Stella Artois (busy background, dim, held in a hand or on a fridge shelf)

## Part 3: the world drinks library (used for search and scans)

1. The library has 63,618 drinks. 30,291 have a photo. 33,327 do not.
2. It has 13,007 brands. 2,198 brands have no photo for any of their drinks.
3. The full list of those 2,198 brands, most drinks first, is in `design-kit/missing-brand-photos.tsv`.
4. Most are small craft breweries outside the US (for example Moersleutel, Burial, Aslin, Modern Times).
5. A scanned drink usually brings its own photo from Open Food Facts, so scans are less affected.
