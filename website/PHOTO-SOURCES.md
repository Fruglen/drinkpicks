# Brand photo sources

Every bottle on the site is the brand's own product photo, taken from its official website (or its parent company's site).
No stock photos. The shelves, lighting, string lights and backgrounds are drawn in code.

How it is built:
- `art/cutouts/<key>.webp`: the bottle cut out of the brand's photo (background removed).
- `tools/scenes.py` (Python, Pillow + numpy) builds `assets/img/photos/`: one 3:4 tile per bottle (`b-<key>.webp`), the lens image, and the shelf scenes (`scene-*.webp`). It also writes `assets/img/pour-bottle.webp` (Hennessy) for the pour clip.
- `src/brand-photos.json` lists each bottle (key, brand, product, site). `{{u:key:W:H}}` in pages points at the local image; `/credits` is built from the list.
- After changing an image, bump `IMGV` in `src/build.mjs` so browsers fetch the new file.

To remove a brand (for example if a brand owner asks): delete its entry in `src/brand-photos.json`, its key in `tools/scenes.py`, and its `{{u:key:...}}` uses in `src/pages` and `src/parts`; run the script and the build, commit, push, redeploy.

Brand names, labels and photos belong to their owners. The footer and /credits say no endorsement is implied. Using brand photos is the owner's (Glen's) decision; brands are being contacted.

| Key | Product | Site | Image file |
|---|---|---|---|
| hennessy | Hennessy V.S cognac | asia.hennessy.com | (Hennessy V.S packshot on asia.hennessy.com) |
| jw-black | Johnnie Walker Black Label | johnniewalker.com | https://images.ctfassets.net/waruwpig3jxu/55BPOqOreCU44edDswoigY/69f7d118d540cb4bb5324b7ba459e62d/JW_Black_Label_PDP_Full_Bottle.avif?fm=png&w=2000 |
| jw-blue | Johnnie Walker Blue Label | johnniewalker.com | https://images.ctfassets.net/waruwpig3jxu/1mDb1GoHH0RwOoLZeeRyRu/8f84ddb44319f604030c08f02cb1b231/Blue_Label_Front_transparent_bottle.avif?fm=png&w=2000 |
| jw-double | Johnnie Walker Double Black | johnniewalker.com | https://images.ctfassets.net/waruwpig3jxu/73pQGVyiufaj0Ya8GTV9mQ/e049551841952367729cdbed3a6ac445/producthero_fullfront_desktop.webp?fm=png&w=2000 |
| jw-green | Johnnie Walker Green Label | johnniewalker.com | https://images.ctfassets.net/waruwpig3jxu/2FimeF3LI1PbHRVWUkG6OC/8ce45e78054bd470698c3b4673c890a6/producthero_fullfront_desktop__750ml.webp?fm=png&w=2000 |
| jw-gold | Johnnie Walker Gold Label Reserve | johnniewalker.com | https://images.ctfassets.net/waruwpig3jxu/41Pn5CAp9j5LGIG5lkskFg/333549fe2d70d26979740c56a95b1b60/Gold_750ml_producthero_fullfront_desktop.avif?fm=png&w=2000 |
| glenfiddich | Glenfiddich 12 Year Old | glenfiddich.com | https://access-sdk-apos.s3.amazonaws.com/attachments/rzxvo4efwccvsq5oo08e9x1d-glenfiddich-12-year-old.full.png |
| jack | Jack Daniel's Old No. 7 | jackdaniels.com | https://cms.jackdaniels.com/sites/default/files/2026-04/Old%20No.%207%20DOM.png |
| makers | Maker's Mark bourbon | makersmark.com | https://www.makersmark.com/sites/default/files/2026-08/makers-mark-bottle-bourbon-whiskey-classic.png |
| woodford | Woodford Reserve bourbon | woodfordreserve.com | https://www.woodfordreserve.com/wp-content/uploads/2019/12/Bourbon-Bottle.png |
| jameson | Jameson Irish whiskey | pernod-ricard.com | https://www.pernod-ricard.com/sites/default/files/styles/packshot_desktop_and_mobile_640_height_/public/2021-04/brand-jameson-packshot-1280px.png.jpg?itok=rVlYNUUn |
| hibiki | Hibiki Japanese Harmony | house.suntory.com | https://house.suntory.com/sites/default/files/2024-11/hibiki-harmony-house-of-suntory.png |
| greygoose | Grey Goose vodka | greygoose.com | https://www.greygoose.com/binaries/content/gallery/greygoose/products/grey-goose-vodka/hero-bottle-750ml.png |
| absolut | Absolut Vodka | pernod-ricard.com | https://www.pernod-ricard.com/sites/default/files/styles/packshot_desktop_and_mobile_640_height_/public/2022-03/absolut_vodka_700ml_front_standard_transparent_background.png.jpg?itok=3Zcfvrg4 |
| bombay | Bombay Sapphire gin | bombaysapphire.com | https://d1y79tpeaemgj5.cloudfront.net/wp-content/uploads/2020/07/01095159/webimage-2C48318B-CAD1-46EC-9E8115FA6161F381.png |
| tanqueray | Tanqueray London Dry gin | tanqueray.com | https://images.ctfassets.net/hs93c4k6gio0/7wrwX1NMblViIWlKHK0XRn/a71f83c3b921da90b2de472a669e7e08/us-london-dry.png |
| patron | Patrón Silver tequila | patrontequila.com | https://www.patrontequila.com/binaries/content/gallery/patrontequila/products/patron-silver/2025_bottle_silver.png |
| donjulio | Don Julio Blanco tequila | donjulio.com | https://images.ctfassets.net/msj5difukazp/12arUTaBIQMlbSDYngSOso/a2e8c97a0b50c762d701d20fd94f498e/Blanco |
| delmaguey | Del Maguey San Luis del Rio Azul mezcal | pernod-ricard.com | https://www.pernod-ricard.com/sites/default/files/styles/packshot_desktop_and_mobile_640_height_/public/2021-04/brand-delmaguey-packshot-1280px.png.jpg?itok=aufRcrZK |
| madre | Madre mezcal | madremezcal.com | https://cdn.shopify.com/s/files/1/0543/3281/7607/files/Screenshot2026-04-02at10.27.30AM.png?v=1775150871 |
| bacardi | Bacardí Superior rum | bacardi.com | https://shop.bacardi.com/cdn/shop/files/Bacardi_Superior_IPX_1l_Gs1.jpg?v=1774905337&width=1500 |
| havana | Havana Club 7 rum | pernod-ricard.com | https://www.pernod-ricard.com/sites/default/files/styles/packshot_desktop_and_mobile_640_height_/public/2024-05/havana_7anos_front.png.jpg?itok=Lr2N5pCp |
| diplomatico | Diplomático Reserva Exclusiva rum | rondiplomatico.com | https://www.rondiplomatico.com/wp-content/uploads/2022/03/ReservaExclusiva_678x1310px.png |
| veuve | Veuve Clicquot Yellow Label | veuveclicquot.com | https://www.veuveclicquot.com/on/demandware.static/-/Sites-mh-master/default/dw3c43f571/images/large/veuve_clicquot/packshots/111111691-yellow-label-new-identity.png |
| moet | Moët & Chandon Impérial, engraved Happy Birthday | moet.com | https://shop-au.moet.com/cdn/shop/files/kk.png?v=1772069341 |
| lamarca | La Marca Prosecco | lamarcaprosecco.com | https://www.lamarcaprosecco.com/dw/image/v2/bfwt_prd/on/demandware.static/-/Sites-lamarca-Library/default/dw0dba4f73/pdp/Ref2026/LAM-DemiSec-DOC.png?sw=1200&sh=1200&sm=fit |
| mionetto | Mionetto Prestige Prosecco | mionetto.com | https://usa.mionetto.com/uploads/4/product/prestige-prosecco-brut-2018-h824-3.png |
| aperol | Aperol aperitivo | camparigroup.com | https://www.camparigroup.com/sites/default/files/styles/png_optimized_resaved/public/images/brands/products/Aperol2026_0.png?itok=LeLNiZ01 |
| campari | Campari bitter | campariacademy.com | https://www.campariacademy.com/en-us/wp-content/uploads/sites/3/2022/07/Campari_Bitter_Bottle-1.png |
| baileys | Baileys Original Irish Cream | baileys.com | https://images.ctfassets.net/p1wk6poseifr/7MqAH3TpYr58PUynz76hxU/dfe82ded5ee3757a0bc698ce5e9553c9/BaileysOriginalIrishCream.png |
| penfolds | Penfolds Bin 389 | penfolds.com | https://us.penfolds.com/cdn/shop/files/PEN_2023_Bin389_CabSauvShir_SouthAus_750_AUS_FB_Cork_1.png?v=1781676449&width=2048 |

Don Julio's site has no plain packshot, so its tile is a crop of the brand's own Blanco ad image. Rémy Martin, The Macallan and Hendrick's had no usable photo on their own sites, so they are not shown.
