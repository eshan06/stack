"""Read every USDA FoodData Central Branded Foods record into one JSON-lines file for build-usda.ts.

    python3 extract_usda.py <usda-zip> <out.jsonl> <work-dir> <nutrient-ids>

<usda-zip>  USDA FoodData Central "Branded Foods" CSV download (FoodData_Central_branded_food_csv_*.zip)
<work-dir>  where to keep a scratch SQLite file while reading (several GB; removed at the end)
<nutrient-ids> the FoodData Central nutrient ids to keep, comma-separated: every one the app
            reads (src/core/usda.ts FDC_NUTRIENT), passed by build-usda.ts

Unlike extract_labels.py, which keeps only what could be a swap candidate, this keeps every
barcode, because any scan can be any food. For each barcode it keeps the newest record (FoodData
Central keeps every past one), with the fields FoodData Central's search API gives and
src/core/usda.ts reads, so a record from here and one from the API read the same way.
Nothing is filtered by country, category or completeness: the API does not filter them either.

The first line is {"meta": {...}} with the download's release. Python's standard library only.
"""
import csv
import io
import json
import os
import re
import sqlite3
import sys
import zipfile

csv.field_size_limit(10**9)

BATCH = 50_000


def batched(rows, insert, db):
    batch = []
    for row in rows:
        batch.append(row)
        if len(batch) >= BATCH:
            db.executemany(insert, batch)
            batch = []
    if batch:
        db.executemany(insert, batch)


def number(value):
    try:
        return float(value) if value else None
    except ValueError:
        return None


def main():
    zip_path, out_path, work, nutrient_ids = sys.argv[1:5]
    os.makedirs(work, exist_ok=True)
    scratch = os.path.join(work, 'usda-extract.sqlite')
    if os.path.exists(scratch):
        os.remove(scratch)
    db = sqlite3.connect(scratch)
    db.executescript(
        """
        PRAGMA journal_mode = OFF;
        PRAGMA synchronous = OFF;
        CREATE TABLE branded (fdc_id INTEGER PRIMARY KEY, gtin_key TEXT, gtin TEXT, brand_owner TEXT, brand_name TEXT,
          ingredients TEXT, serving_size REAL, serving_size_unit TEXT, household TEXT, category TEXT, market_country TEXT);
        CREATE TABLE food (fdc_id INTEGER PRIMARY KEY, description TEXT, published TEXT);
        CREATE TABLE nutrient (fdc_id INTEGER, nutrient_id INTEGER, amount REAL);
        """
    )

    with zipfile.ZipFile(zip_path) as z:
        names = z.namelist()

        def rows(name):
            path = next(n for n in names if n.endswith('/' + name))
            return csv.DictReader(io.TextIOWrapper(z.open(path), encoding='utf-8', newline=''))

        release = re.search(r'(\d{4}-\d{2}-\d{2})', names[0])

        def branded():
            for r in rows('branded_food.csv'):
                gtin = r.get('gtin_upc') or ''
                # The key only groups a barcode's records; build-usda.ts reads the barcode itself.
                key = re.sub(r'\D', '', gtin).lstrip('0')
                if not key:
                    continue
                yield (
                    int(r['fdc_id']), key, gtin, r.get('brand_owner') or '', r.get('brand_name') or '',
                    r.get('ingredients') or '', number(r.get('serving_size')), r.get('serving_size_unit') or '',
                    r.get('household_serving_fulltext') or '', r.get('branded_food_category') or '', r.get('market_country') or '',
                )

        batched(branded(), 'INSERT OR REPLACE INTO branded VALUES (?,?,?,?,?,?,?,?,?,?,?)', db)
        print('branded_food.csv read', file=sys.stderr)

        def foods():
            for r in rows('food.csv'):
                if r.get('data_type') == 'branded_food':
                    yield (int(r['fdc_id']), r.get('description') or '', r.get('publication_date') or '')

        batched(foods(), 'INSERT OR REPLACE INTO food VALUES (?,?,?)', db)
        print('food.csv read', file=sys.stderr)

        wanted = {str(int(n)) for n in nutrient_ids.split(',')}

        def nutrients():
            for r in rows('food_nutrient.csv'):
                if r['nutrient_id'] in wanted:
                    amount = number(r.get('amount'))
                    if amount is not None:
                        yield (int(r['fdc_id']), int(r['nutrient_id']), amount)

        batched(nutrients(), 'INSERT INTO nutrient VALUES (?,?,?)', db)
        print('food_nutrient.csv read', file=sys.stderr)

    db.executescript(
        """
        CREATE INDEX nutrient_by_food ON nutrient (fdc_id);
        CREATE TABLE newest AS
          SELECT fdc_id FROM (
            SELECT b.fdc_id, ROW_NUMBER() OVER (PARTITION BY b.gtin_key ORDER BY f.published DESC, b.fdc_id DESC) AS n
            FROM branded b JOIN food f USING (fdc_id)
          ) WHERE n = 1;
        """
    )

    n = 0
    with open(out_path + '.tmp', 'w') as out:
        out.write(json.dumps({'meta': {'usda': {'release': release.group(1) if release else None}}}) + '\n')
        query = db.execute(
            """
            SELECT b.fdc_id, f.description, f.published, b.gtin, b.brand_owner, b.brand_name, b.ingredients, b.serving_size,
                   b.serving_size_unit, b.household, b.category, b.market_country,
                   (SELECT json_group_array(json_object('nutrientId', nutrient_id, 'value', amount)) FROM nutrient m WHERE m.fdc_id = b.fdc_id)
            FROM newest JOIN branded b USING (fdc_id) JOIN food f USING (fdc_id)
            ORDER BY b.fdc_id
            """
        )
        for row in query:
            fid, description, published, gtin, owner, brand, ingredients, size, unit, household, category, country, nutrients = row
            food = {
                'fdcId': fid,
                'dataType': 'Branded',
                'description': description,
                'publishedDate': published,
                'gtinUpc': gtin,
                'brandOwner': owner,
                'brandName': brand,
                'ingredients': ingredients,
                'servingSize': size,
                'servingSizeUnit': unit,
                'householdServingFullText': household,
                'foodCategory': category,
                'marketCountry': country,
                'foodNutrients': json.loads(nutrients),
            }
            out.write(json.dumps({'usda': food}, separators=(',', ':')) + '\n')
            n += 1
    db.close()
    os.remove(scratch)
    os.replace(out_path + '.tmp', out_path)
    print('USDA', {'release': release.group(1) if release else None, 'records': n}, file=sys.stderr)


if __name__ == '__main__':
    main()
