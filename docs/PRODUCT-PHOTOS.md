# Bottle photos and where they come from

Every bottle in Drinkpicks shows a real picture or no picture at all:

1. The brand's own bottle picture, for the 30 bottles the Drinkpicks website has an official photo of. These are cut out of
   their studio background and bundled in the app (`app/assets/bottles`, made by `app/tools/brand-bottles/make.sh`). The 3D bar
   builds bottles only from these. Bottles without one get a brass name plate on the shelf (see MISSING-BOTTLE-PHOTOS.md).
2. In lists, the real product photo of that exact bottle, found by the bottle's name: from [Open Food Facts](https://world.openfoodfacts.org),
   or, for a few bottles, a free-licensed photo from [Wikimedia Commons](https://commons.wikimedia.org).
3. If neither exists, a small glass mark. Never a drawn bottle, never a different brand's bottle, and never the person's own
   photo: a photo they take only identifies the bottle and is then deleted (since build 20).

The AI-made stand-in bottle pictures (b-*.jpg) were removed on Dec 9, 2026.

**Licence:** Open Food Facts product photos are licensed CC BY-SA 3.0 by their contributors
(https://creativecommons.org/licenses/by-sa/3.0/). The app credits Open Food Facts in Settings and wherever
a bottle is added. Brand names and labels shown in the photos belong to their owners; showing a product
photo of a bottle the person owns does not mean the brand endorses Drinkpicks.

The photo list lives in `app/src/data/catalog-images.json`, made by `app/tools/catalog-images.mjs`.
Rebuild this page after running that tool. Photos checked by hand, each with its source, author and licence, live in
`app/src/data/hand-picked-photos.json` (they win over the tool's list). The app links to the public credits page,
https://fruglen.github.io/drinkpicks/credits/, from Settings > Photo credits.

## Hand-picked bottle photos (5)

Wikimedia Commons photos are cropped to the bottle, resized, and hosted on the Drinkpicks site under `docs/bottles/`.
Crops of CC BY-SA photos are shared under the same licence.

| Bottle | Source | Photo used | Author | Licence | Changes |
|---|---|---|---|---|---|
| Don Julio Blanco | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Don_Julio_Blanco_Tequila_01.tif) | [photo](https://fruglen.github.io/drinkpicks/bottles/don-julio-blanco.jpg) | Indrajit Das | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Cropped, resized |
| Johnnie Walker Black | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Johnnie_Walker_Black_Label.jpg) | [photo](https://fruglen.github.io/drinkpicks/bottles/johnnie-walker-black.jpg) | Iceman7840 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Cropped (box removed), resized |
| Hennessy XO | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Hennessy_XO_(34071154281).jpg) | [photo](https://fruglen.github.io/drinkpicks/bottles/hennessy-xo.jpg) | Paul Sableman | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Cropped, resized |
| Casamigos Reposado | [Open Food Facts 0856724006237](https://world.openfoodfacts.org/product/0856724006237) | [photo](https://images.openfoodfacts.org/images/products/085/672/400/6237/front_en.3.400.jpg) | Open Food Facts contributors | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | None |
| Don Julio Reposado | [Open Food Facts 0674545000414](https://world.openfoodfacts.org/product/0674545000414) | [photo](https://images.openfoodfacts.org/images/products/067/454/500/0414/front_en.3.400.jpg) | Open Food Facts contributors | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | None |

## Sample bottles with no real photo yet (2)

These show the drawn bottle until a real photo is found:

- La Marca Prosecco
- Del Maguey Vida. Searched Open Food Facts, Wikimedia Commons and Openverse (Dec 8, 2026). The only free photos show
  Del Maguey bottles at an event, and none shows a label we can confirm is Vida, so none is used.

## Catalog bottles with an Open Food Facts photo from the tool (82 of 112)

| Bottle | Open Food Facts product | Photo | Licence |
|---|---|---|---|
| Hennessy VS | [3245990255307](https://world.openfoodfacts.org/product/3245990255307) | [photo](https://images.openfoodfacts.org/images/products/324/599/025/5307/front_en.11.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Hennessy VSOP | [0081753832179](https://world.openfoodfacts.org/product/0081753832179) | [photo](https://images.openfoodfacts.org/images/products/008/175/383/2179/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Rémy Martin 1738 | [3024480010233](https://world.openfoodfacts.org/product/3024480010233) | [photo](https://images.openfoodfacts.org/images/products/302/448/001/0233/front_fr.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Rémy Martin VSOP | [3024480008797](https://world.openfoodfacts.org/product/3024480008797) | [photo](https://images.openfoodfacts.org/images/products/302/448/000/8797/front_fr.14.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Courvoisier VS | [3049197110076](https://world.openfoodfacts.org/product/3049197110076) | [photo](https://images.openfoodfacts.org/images/products/304/919/711/0076/front_it.5.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Johnnie Walker Red | [5000267014203](https://world.openfoodfacts.org/product/5000267014203) | [photo](https://images.openfoodfacts.org/images/products/500/026/701/4203/front_fr.35.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Macallan 12 | [5010314306946](https://world.openfoodfacts.org/product/5010314306946) | [photo](https://images.openfoodfacts.org/images/products/501/031/430/6946/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Glenfiddich 12 | [5010327000176](https://world.openfoodfacts.org/product/5010327000176) | [photo](https://images.openfoodfacts.org/images/products/501/032/700/0176/front_en.33.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Lagavulin 16 | [5000281003627](https://world.openfoodfacts.org/product/5000281003627) | [photo](https://images.openfoodfacts.org/images/products/500/028/100/3627/front_en.11.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Jameson | [5011007028701](https://world.openfoodfacts.org/product/5011007028701) | [photo](https://images.openfoodfacts.org/images/products/501/100/702/8701/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Tullamore D.E.W. | [5011026108033](https://world.openfoodfacts.org/product/5011026108033) | [photo](https://images.openfoodfacts.org/images/products/501/102/610/8033/front_fr.31.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Crown Royal | [0087000700604](https://world.openfoodfacts.org/product/0087000700604) | [photo](https://images.openfoodfacts.org/images/products/008/700/070/0604/front_en.5.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Maker's Mark | [0085246139424](https://world.openfoodfacts.org/product/0085246139424) | [photo](https://images.openfoodfacts.org/images/products/008/524/613/9424/front_en.11.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Buffalo Trace | [0080244009250](https://world.openfoodfacts.org/product/0080244009250) | [photo](https://images.openfoodfacts.org/images/products/008/024/400/9250/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Woodford Reserve | [0081128001933](https://world.openfoodfacts.org/product/0081128001933) | [photo](https://images.openfoodfacts.org/images/products/008/112/800/1933/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Bulleit Bourbon | [0082000789611](https://world.openfoodfacts.org/product/0082000789611) | [photo](https://images.openfoodfacts.org/images/products/008/200/078/9611/front_es.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Jack Daniel's Old No. 7 | [5099873089798](https://world.openfoodfacts.org/product/5099873089798) | [photo](https://images.openfoodfacts.org/images/products/509/987/308/9798/front_de.52.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Jim Beam | [0080686002130](https://world.openfoodfacts.org/product/0080686002130) | [photo](https://images.openfoodfacts.org/images/products/008/068/600/2130/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Angel's Envy | [0850047003003](https://world.openfoodfacts.org/product/0850047003003) | [photo](https://images.openfoodfacts.org/images/products/085/004/700/3003/front_fr.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Suntory Toki | [4901777303553](https://world.openfoodfacts.org/product/4901777303553) | [photo](https://images.openfoodfacts.org/images/products/490/177/730/3553/front_fr.4.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Bulleit Rye | [0082000789628](https://world.openfoodfacts.org/product/0082000789628) | [photo](https://images.openfoodfacts.org/images/products/008/200/078/9628/front_de.4.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Casamigos Blanco | [0856724006114](https://world.openfoodfacts.org/product/0856724006114) | [photo](https://images.openfoodfacts.org/images/products/085/672/400/6114/front_en.6.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Patrón Silver | [0721733000739](https://world.openfoodfacts.org/product/0721733000739) | [photo](https://images.openfoodfacts.org/images/products/072/173/300/0739/front_de.6.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Espolòn Blanco | [0664804000378](https://world.openfoodfacts.org/product/0664804000378) | [photo](https://images.openfoodfacts.org/images/products/066/480/400/0378/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Herradura Reposado | [7501145233382](https://world.openfoodfacts.org/product/7501145233382) | [photo](https://images.openfoodfacts.org/images/products/750/114/523/3382/front_es.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| 1800 Silver | [7501035013117](https://world.openfoodfacts.org/product/7501035013117) | [photo](https://images.openfoodfacts.org/images/products/750/103/501/3117/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Grey Goose | [0080480280017](https://world.openfoodfacts.org/product/0080480280017) | [photo](https://images.openfoodfacts.org/images/products/008/048/028/0017/front_en.18.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Tito's Handmade Vodka | [0619947000099](https://world.openfoodfacts.org/product/0619947000099) | [photo](https://images.openfoodfacts.org/images/products/061/994/700/0099/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Absolut | [7312040017683](https://world.openfoodfacts.org/product/7312040017683) | [photo](https://images.openfoodfacts.org/images/products/731/204/001/7683/front_de.54.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Belvedere | [0087116069688](https://world.openfoodfacts.org/product/0087116069688) | [photo](https://images.openfoodfacts.org/images/products/008/711/606/9688/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Smirnoff No. 21 | [5410316967686](https://world.openfoodfacts.org/product/5410316967686) | [photo](https://images.openfoodfacts.org/images/products/541/031/696/7686/front_en.5.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Bombay Sapphire | [7640175740030](https://world.openfoodfacts.org/product/7640175740030) | [photo](https://images.openfoodfacts.org/images/products/764/017/574/0030/front_en.9.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Hendrick's | [5010327755014](https://world.openfoodfacts.org/product/5010327755014) | [photo](https://images.openfoodfacts.org/images/products/501/032/775/5014/front_nl.66.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Bacardí Superior | [0080480015602](https://world.openfoodfacts.org/product/0080480015602) | [photo](https://images.openfoodfacts.org/images/products/008/048/001/5602/front_en.8.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Captain Morgan Spiced | [0087000002715](https://world.openfoodfacts.org/product/0087000002715) | [photo](https://images.openfoodfacts.org/images/products/008/700/000/2715/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Bumbu | [8997011932012](https://world.openfoodfacts.org/product/8997011932012) | [photo](https://images.openfoodfacts.org/images/products/899/701/193/2012/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Diplomático Reserva | [5099873029343](https://world.openfoodfacts.org/product/5099873029343) | [photo](https://images.openfoodfacts.org/images/products/509/987/302/9343/front_de.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Mount Gay Eclipse | [0087236950033](https://world.openfoodfacts.org/product/0087236950033) | [photo](https://images.openfoodfacts.org/images/products/008/723/695/0033/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Malibu | [0089540448992](https://world.openfoodfacts.org/product/0089540448992) | [photo](https://images.openfoodfacts.org/images/products/008/954/044/8992/front_en.7.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Baileys | [0086767210029](https://world.openfoodfacts.org/product/0086767210029) | [photo](https://images.openfoodfacts.org/images/products/008/676/721/0029/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Kahlúa | [0089540122700](https://world.openfoodfacts.org/product/0089540122700) | [photo](https://images.openfoodfacts.org/images/products/008/954/012/2700/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Grand Marnier | [3018300005448](https://world.openfoodfacts.org/product/3018300005448) | [photo](https://images.openfoodfacts.org/images/products/301/830/000/5448/front_en.6.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Cointreau | [3035542001908](https://world.openfoodfacts.org/product/3035542001908) | [photo](https://images.openfoodfacts.org/images/products/303/554/200/1908/front_ru.12.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Aperol | [0721059002387](https://world.openfoodfacts.org/product/0721059002387) | [photo](https://images.openfoodfacts.org/images/products/072/105/900/2387/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Campari | [3057770000508](https://world.openfoodfacts.org/product/3057770000508) | [photo](https://images.openfoodfacts.org/images/products/305/777/000/0508/front_en.5.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Disaronno | [8001110016303](https://world.openfoodfacts.org/product/8001110016303) | [photo](https://images.openfoodfacts.org/images/products/800/111/001/6303/front_es.64.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| St-Germain | [7640175680176](https://world.openfoodfacts.org/product/7640175680176) | [photo](https://images.openfoodfacts.org/images/products/764/017/568/0176/front_fr.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Fireball | [0088004040888](https://world.openfoodfacts.org/product/0088004040888) | [photo](https://images.openfoodfacts.org/images/products/008/800/404/0888/front_en.7.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Moët Impérial | [3185370001233](https://world.openfoodfacts.org/product/3185370001233) | [photo](https://images.openfoodfacts.org/images/products/318/537/000/1233/front_fr.4.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Veuve Clicquot | [3049614134852](https://world.openfoodfacts.org/product/3049614134852) | [photo](https://images.openfoodfacts.org/images/products/304/961/413/4852/front_en.4.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Dom Pérignon | [3185370689806](https://world.openfoodfacts.org/product/3185370689806) | [photo](https://images.openfoodfacts.org/images/products/318/537/068/9806/front_fr.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Heineken | [8712000022662](https://world.openfoodfacts.org/product/8712000022662) | [photo](https://images.openfoodfacts.org/images/products/871/200/002/2662/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Heineken 0.0 | [5942105010995](https://world.openfoodfacts.org/product/5942105010995) | [photo](https://images.openfoodfacts.org/images/products/594/210/501/0995/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Corona Extra | [75032814](https://world.openfoodfacts.org/product/75032814) | [photo](https://images.openfoodfacts.org/images/products/75032814/front_en.154.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Corona Premier | [0033544950418](https://world.openfoodfacts.org/product/0033544950418) | [photo](https://images.openfoodfacts.org/images/products/003/354/495/0418/front_en.9.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Modelo Especial | [75031602](https://world.openfoodfacts.org/product/75031602) | [photo](https://images.openfoodfacts.org/images/products/75031602/front_en.11.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Modelo Negra | [08066349](https://world.openfoodfacts.org/product/08066349) | [photo](https://images.openfoodfacts.org/images/products/08066349/front_en.24.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Pacifico | [0767330195546](https://world.openfoodfacts.org/product/0767330195546) | [photo](https://images.openfoodfacts.org/images/products/076/733/019/5546/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Michelob Ultra | [0062067547874](https://world.openfoodfacts.org/product/0062067547874) | [photo](https://images.openfoodfacts.org/images/products/006/206/754/7874/front_en.7.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Bud Light | [01810622](https://world.openfoodfacts.org/product/01810622) | [photo](https://images.openfoodfacts.org/images/products/01810622/front_en.19.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Budweiser | [5014379025385](https://world.openfoodfacts.org/product/5014379025385) | [photo](https://images.openfoodfacts.org/images/products/501/437/902/5385/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Coors Light | [07199840](https://world.openfoodfacts.org/product/07199840) | [photo](https://images.openfoodfacts.org/images/products/07199840/front_en.19.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Miller Lite | [03435515](https://world.openfoodfacts.org/product/03435515) | [photo](https://images.openfoodfacts.org/images/products/03435515/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Stella Artois | [5410228141235](https://world.openfoodfacts.org/product/5410228141235) | [photo](https://images.openfoodfacts.org/images/products/541/022/814/1235/front_en.28.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Guinness Draught | [5000213027738](https://world.openfoodfacts.org/product/5000213027738) | [photo](https://images.openfoodfacts.org/images/products/500/021/302/7738/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Blue Moon Belgian White | [0000008787337](https://world.openfoodfacts.org/product/0000008787337) | [photo](https://images.openfoodfacts.org/images/products/000/000/878/7337/front_en.20.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Shiner Bock | [0088573444445](https://world.openfoodfacts.org/product/0088573444445) | [photo](https://images.openfoodfacts.org/images/products/008/857/344/4445/front_en.4.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Lone Star | [0073360187513](https://world.openfoodfacts.org/product/0073360187513) | [photo](https://images.openfoodfacts.org/images/products/007/336/018/7513/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Yuengling Lager | [0089924788874](https://world.openfoodfacts.org/product/0089924788874) | [photo](https://images.openfoodfacts.org/images/products/008/992/478/8874/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Samuel Adams Boston Lager | [0087692000051](https://world.openfoodfacts.org/product/0087692000051) | [photo](https://images.openfoodfacts.org/images/products/008/769/200/0051/front_fr.8.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Lagunitas IPA | [0723830111127](https://world.openfoodfacts.org/product/0723830111127) | [photo](https://images.openfoodfacts.org/images/products/072/383/011/1127/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Tecate | [75004132](https://world.openfoodfacts.org/product/75004132) | [photo](https://images.openfoodfacts.org/images/products/75004132/front_es.12.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Busch Light | [0018200860317](https://world.openfoodfacts.org/product/0018200860317) | [photo](https://images.openfoodfacts.org/images/products/001/820/086/0317/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Natural Light | [01854422](https://world.openfoodfacts.org/product/01854422) | [photo](https://images.openfoodfacts.org/images/products/01854422/front_en.14.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Kona Big Wave | [0796030250965](https://world.openfoodfacts.org/product/0796030250965) | [photo](https://images.openfoodfacts.org/images/products/079/603/025/0965/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Peroni Nastro Azzurro | [8008440212481](https://world.openfoodfacts.org/product/8008440212481) | [photo](https://images.openfoodfacts.org/images/products/800/844/021/2481/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| White Claw Hard Seltzer | [5391537510021](https://world.openfoodfacts.org/product/5391537510021) | [photo](https://images.openfoodfacts.org/images/products/539/153/751/0021/front_en.14.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Truly Hard Seltzer | [0087692009900](https://world.openfoodfacts.org/product/0087692009900) | [photo](https://images.openfoodfacts.org/images/products/008/769/200/9900/front_en.6.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| High Noon Sun Sips | [0085000034750](https://world.openfoodfacts.org/product/0085000034750) | [photo](https://images.openfoodfacts.org/images/products/008/500/003/4750/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Topo Chico Hard Seltzer | [0021136181166](https://world.openfoodfacts.org/product/0021136181166) | [photo](https://images.openfoodfacts.org/images/products/002/113/618/1166/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Angry Orchard Crisp Apple | [0087692023777](https://world.openfoodfacts.org/product/0087692023777) | [photo](https://images.openfoodfacts.org/images/products/008/769/202/3777/front_en.3.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |
| Strongbow | [5942105011114](https://world.openfoodfacts.org/product/5942105011114) | [photo](https://images.openfoodfacts.org/images/products/594/210/501/1114/front_en.4.400.jpg) | CC BY-SA 3.0, Open Food Facts contributors |

## Catalog bottles with no real photo yet (25)

- Martell Blue Swift
- D'USSÉ VSOP
- Johnnie Walker Blue
- Glenlivet 12
- Wild Turkey 101
- Garrison Brothers Small Batch
- Balcones Texas Single Malt
- Hibiki Harmony
- Don Julio 1942
- Clase Azul Reposado
- Del Maguey Vida
- Ketel One
- Cîroc
- Tanqueray London Dry
- Beefeater
- Aviation
- Martini & Rossi Sweet Vermouth
- Dolin Dry Vermouth
- La Marca Prosecco
- Josh Cellars Cabernet
- Caymus Cabernet
- Meiomi Pinot Noir
- Dos Equis Lager
- Sierra Nevada Pale Ale
- Voodoo Ranger IPA
