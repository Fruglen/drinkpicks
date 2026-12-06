# drinks.tsv: the world drinks library

About 63,600 drinks (beer, wine, spirits, cider, liqueur, mixers and drinks without alcohol) that ship inside the app.
Search and barcode scans use it on the phone, offline.

Built by `node tools/build-world-drinks.mjs` from:

- **Open Food Facts** (openfoodfacts.org): drinks from the full product export. Data under the
  [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Product photos are linked, not copied, and are CC BY-SA.
- **Wikidata** (wikidata.org): items that are alcoholic drinks. CC0.
- **Oregon Liquor & Cannabis Commission** product list (data.oregon.gov), a public record.

Because it contains Open Food Facts data, this file is a derived database and is offered under the
**ODbL 1.0**. You may use, share and adapt it if you credit the sources above and share changes under the same license.

Facts only: name, maker, kind, size, ABV, barcodes, a photo id and a country. No prices.

Columns (tab separated, one drink per line, lines starting with `#` are notes):
name, brand, kind, size ml, ABV %, barcodes (comma separated), photo id, country (ISO code), sources (`o` Open Food Facts, `w` Wikidata, `l` Oregon), search key.
