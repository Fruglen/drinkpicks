# Image sources for the Drinkpicks prototype

> **Dec 9, 2026:** the app no longer uses the AI-made bottle pictures (b-*.jpg). Bottles now show real product
> photos or the drawn bottle. See docs/PRODUCT-PHOTOS.md.
>
> **Dec 8, 2026:** the AI-made scene photos are replaced with real photos from Wikimedia Commons (below).
> lineup.jpg is deleted. The tables further down are kept as history of the first prototype only.

## Scene photos in the app now (real photos)

Cropped, resized and slightly darkened (brightness 0.6 and saturation 0.82 for the bar (0.66 for the web cover), 0.82 or 0.78 for the party) so text stays readable
on the dark theme. Credited in the app at Settings > Photo credits (https://fruglen.github.io/drinkpicks/credits/).

| Asset | What it shows | Source | Author | Licence | Used on |
|---|---|---|---|---|---|
| app/assets/photos/shelf-hero.jpg (1200x800) | A warmly lit cabinet full of bottles | [Liquor Cabinet](https://commons.wikimedia.org/wiki/File:Liquor_Cabinet_(4233482692).jpg) | xlibber | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Welcome, My Bar header, "Bar" invite cover |
| docs/i/cover-bar.jpg (750x1000) | Same photo, tall crop | Same | xlibber | CC BY 2.0 | Web invite, "Bar" cover |
| app/assets/photos/party.jpg (1200x800) | Two hands toasting with red cocktails in a garden | [Women cheering with cocktail glasses](https://commons.wikimedia.org/wiki/File:Women_cheering_with_cocktail_glasses._(51634338575).jpg) | Nenad Stojkovic | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | "Party" invite cover |
| docs/i/cover-party.jpg (750x1000) | Same photo, tall crop | Same | Nenad Stojkovic | CC BY 2.0 | Web invite, "Party" cover |
| docs/i/og.jpg (1200x630) | Same photo with "You are invited" in DM Serif Display and Inter | Same | Nenad Stojkovic | CC BY 2.0 | Invite link preview in iMessage |

No people's faces are shown, so no one in a photo looks like they endorse the app.

## First prototype (history, AI-made, no longer used)

All photos in this prototype were made with AI image generation on Dec 4, 2026.
They were made in Figma (Figma AI image tool, model "gpt-image-2.5-flare") in the file
"Dream Peaks – bottle photos" in Glen's Drinkpick Figma team. No stock or copyrighted
photos were used. Free stock sites (Unsplash, Pexels, Wikimedia Commons) could not be
reached from the design workspace, so the images were generated instead.

Labels on the bottles are plain stand-ins ("Cognac VS", "Tequila Blanco"), not real brand
labels. The bottle names in the app (Rémy Martin 1738, Hennessy VS and so on) are sample data.
In a real build, each bottle would show the retailer's product photo from the store feed.

| Asset | What it shows | Made from | Used on |
|---|---|---|---|
| shelf-hero.jpg | Home bar, two lit walnut shelves | Figma AI, prompt "stylish home bar at night…" | Welcome, My Bar, AI shelf scan |
| lineup.jpg | Eight bottles on one shelf | Figma AI, prompt "one long dark walnut bar shelf…" | Source for bottle cut-outs |
| party.jpg | Friends at a house party behind a bar counter | Figma AI, prompt "friends' house party at night…" | Parties, past party |
| b-cognac-xo.jpg | Cognac decanter (stands in for Rémy Martin 1738) | Cropped from shelf-hero | My Bar, Bottle, Reorder, Chip in, party lists |
| b-scotch.jpg | Scotch bottle (Johnnie Walker Black) | Cropped from shelf-hero | My Bar, Weekend check, AI scan |
| b-irish.jpg | Irish whiskey (Jameson) | Cropped from shelf-hero | My Bar, party list, AI scan |
| b-tequila.jpg | Tequila blanco (Don Julio Blanco, Casamigos Blanco) | Cropped from shelf-hero | My Bar, parties, AI scan |
| b-vodka.jpg | Vodka (Grey Goose, Tito's) | Cropped from shelf-hero | My Bar, Reorder, past party |
| b-cream.jpg | Cream liqueur (Baileys) | Cropped from shelf-hero | My Bar, AI scan |
| b-champagne.jpg | Champagne (Moët Impérial) | Cropped from shelf-hero | My Bar, parties |
| b-cognac-vs.jpg | Cognac VS (Hennessy VS / XO) | Cropped from lineup | My Bar, friend's bar, parties |
| b-bourbon.jpg | Bourbon (Crown Royal stand-in) | Cropped from lineup | Parties |
| b-rum.jpg | Spiced rum (Bumbu) | Cropped from lineup | Mike's bar |
| b-gin.jpg | London dry gin (Bombay Sapphire) | Cropped from lineup | Mike's bar |
| b-mezcal.jpg | Agave spirit (Casamigos Reposado) | Cropped from lineup | Mike's bar, suggestions |
| b-japanese.jpg | Single malt (Macallan 12) | Cropped from lineup | Mike's bar |
| b-redwine.jpg | Red wine | Cropped from lineup | Past party |
| b-prosecco.jpg | Sparkling wine (Veuve Clicquot) | Cropped from lineup | Mike's bar |
