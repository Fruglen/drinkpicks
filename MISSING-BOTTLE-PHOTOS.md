# Bottles still missing a brand bottle picture

Updated December 9, 2026 (build 21).

## How the bar shows bottles (build 20)

1. Scanning or photographing a bottle only identifies it, for example "Don Julio Reposado". The photo is never saved or used.
2. The bottle on the shelf is the brand's own bottle picture, made into a clean 3D bottle: the brand's label, the bottle's real outline, no photo background.
3. The brand pictures come from the brands' own official bottle photos: 30 from the Drinkpicks website (drinkpicks.vercel.app), plus Don Julio Reposado from donjulio.com and Heineken from heineken.com (build 21, downloaded with Glen's OK). The app now has 32 built in.
4. A bottle with no brand picture yet stands on the shelf as a brass name plate with its name. Nothing is drawn, and no photo with a background is used.

## Part 1: bottles that have a brand picture (32)

Catalog bottles (25 of 112):

- Don Julio Reposado (Tequila)
- Heineken (Beer)

- Hennessy VS (Cognac)
- Johnnie Walker Black (Whiskey)
- Johnnie Walker Blue (Whiskey)
- Glenfiddich 12 (Whiskey)
- Jameson (Whiskey)
- Maker's Mark (Whiskey)
- Woodford Reserve (Whiskey)
- Jack Daniel's Old No. 7 (Whiskey)
- Hibiki Harmony (Whiskey)
- Patrón Silver (Tequila)
- Del Maguey Vida (Mezcal)
- Grey Goose (Vodka)
- Absolut (Vodka)
- Bombay Sapphire (Gin)
- Tanqueray London Dry (Gin)
- Bacardí Superior (Rum)
- Diplomático Reserva (Rum)
- Baileys (Liqueur)
- Aperol (Liqueur)
- Campari (Liqueur)
- Moët Impérial (Champagne)
- Veuve Clicquot (Champagne)
- La Marca Prosecco (Sparkling)

Also matched when someone adds them (not in the catalog list):

- Havana Club 7 (Rum)
- Madre Mezcal (Mezcal)
- Mionetto Prosecco (Sparkling)
- Penfolds Bin 389 (Wine)
- Johnnie Walker Double Black (Whiskey)
- Johnnie Walker Gold Label (Whiskey)
- Johnnie Walker Green Label (Whiskey)

## Part 2: catalog bottles with no brand picture yet (87 of 112)

These show a brass name plate on the shelf until a brand picture is added.

- Hennessy VSOP (Cognac)
- Hennessy XO (Cognac)
- Rémy Martin 1738 (Cognac)
- Rémy Martin VSOP (Cognac)
- Courvoisier VS (Cognac)
- Martell Blue Swift (Cognac)
- D'USSÉ VSOP (Cognac)
- Johnnie Walker Red (Whiskey)
- Macallan 12 (Whiskey)
- Glenlivet 12 (Whiskey)
- Lagavulin 16 (Whiskey)
- Tullamore D.E.W. (Whiskey)
- Crown Royal (Whiskey)
- Buffalo Trace (Whiskey)
- Bulleit Bourbon (Whiskey)
- Jim Beam (Whiskey)
- Wild Turkey 101 (Whiskey)
- Angel's Envy (Whiskey)
- Garrison Brothers Small Batch (Whiskey)
- Balcones Texas Single Malt (Whiskey)
- Suntory Toki (Whiskey)
- Bulleit Rye (Whiskey)
- Don Julio Blanco (Tequila)
- Don Julio 1942 (Tequila)
- Casamigos Blanco (Tequila)
- Casamigos Reposado (Tequila)
- Espolòn Blanco (Tequila)
- Clase Azul Reposado (Tequila)
- Herradura Reposado (Tequila)
- 1800 Silver (Tequila)
- Tito's Handmade Vodka (Vodka)
- Ketel One (Vodka)
- Belvedere (Vodka)
- Smirnoff No. 21 (Vodka)
- Cîroc (Vodka)
- Hendrick's (Gin)
- Beefeater (Gin)
- Aviation (Gin)
- Captain Morgan Spiced (Rum)
- Bumbu (Rum)
- Mount Gay Eclipse (Rum)
- Malibu (Rum)
- Kahlúa (Liqueur)
- Grand Marnier (Liqueur)
- Cointreau (Liqueur)
- Disaronno (Liqueur)
- St-Germain (Liqueur)
- Fireball (Liqueur)
- Martini & Rossi Sweet Vermouth (Vermouth)
- Dolin Dry Vermouth (Vermouth)
- Dom Pérignon (Champagne)
- Josh Cellars Cabernet (Wine)
- Caymus Cabernet (Wine)
- Meiomi Pinot Noir (Wine)
- Heineken 0.0 (Non-alcoholic)
- Corona Extra (Beer)
- Corona Premier (Beer)
- Modelo Especial (Beer)
- Modelo Negra (Beer)
- Pacifico (Beer)
- Dos Equis Lager (Beer)
- Michelob Ultra (Beer)
- Bud Light (Beer)
- Budweiser (Beer)
- Coors Light (Beer)
- Miller Lite (Beer)
- Stella Artois (Beer)
- Guinness Draught (Beer)
- Blue Moon Belgian White (Beer)
- Shiner Bock (Beer)
- Lone Star (Beer)
- Yuengling Lager (Beer)
- Sierra Nevada Pale Ale (Beer)
- Samuel Adams Boston Lager (Beer)
- Lagunitas IPA (Beer)
- Voodoo Ranger IPA (Beer)
- Tecate (Beer)
- Busch Light (Beer)
- Natural Light (Beer)
- Kona Big Wave (Beer)
- Peroni Nastro Azzurro (Beer)
- White Claw Hard Seltzer (Seltzer)
- Truly Hard Seltzer (Seltzer)
- High Noon Sun Sips (Seltzer)
- Topo Chico Hard Seltzer (Seltzer)
- Angry Orchard Crisp Apple (Cider)
- Strongbow (Cider)

Bottles people type in that are not in the catalog also get a name plate, unless they match one of the 32 brand pictures.

## Notes on the pictures we have

1. Moët Impérial: the website photo is a special "Happy Birthday" edition label. Swap in the standard label when you have it.
2. Glenfiddich 12: the left edge of the label is slightly cut, because the gift tube covers it in the website photo.
3. Don Julio Reposado: the picture is the bottle photo from donjulio.com. Heineken: the bottle photo from heineken.com (the small bottle; the label is the same).

## How to add more brand pictures

1. Get the brand's official bottle photo: one bottle, straight on, whole bottle in frame. A plain or studio background is fine; it is removed.
2. Save it as `design-kit/images/brand-bottles/b-<name>.webp` (or .png), for example `b-donjulio-reposado.webp`.
3. Run this from the project folder:

```bash
bash app/tools/brand-bottles/make.sh
```

4. Add a line for it in `app/src/data/brand-bottles.ts` (its file, height, shape and the names it should match).
5. Check it on the bar, then build.

Glen allowed downloading the official pictures from donjulio.com and heineken.com (December 9). For any other brand site, ask Glen first, or Glen can supply the photos.
