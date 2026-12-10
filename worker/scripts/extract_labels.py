"""Read the two label databases' bulk downloads into one JSON-lines file for build-candidates.ts.

    python3 extract_labels.py <usda-zip> <dsld-zip> <categories.json> <out.jsonl> <nutrient-ids>

<usda-zip>       USDA FoodData Central "Branded Foods" CSV download (FoodData_Central_branded_food_csv_*.zip)
<dsld-zip>       NIH DSLD "full database" JSON download (DSLD-full-database-JSON.zip)
<categories.json> the USDA categories a candidate can be filed under (written by build-candidates.ts)
<nutrient-ids>   the FoodData Central nutrient ids to keep, comma-separated: every one the app
                 reads (src/core/usda.ts FDC_NUTRIENT), passed by build-candidates.ts

This only narrows the downloads to what could be a candidate, so the build reads megabytes,
not gigabytes. Every rule that decides what is a candidate is in src/core/candidates.ts:
- USDA: US foods filed under one of the given categories, with an ingredient list and a protein
  value, the newest record for each barcode, with the fields FoodData Central's search API gives
  plus the publication, modified, available and discontinued dates.
- DSLD: labels marked on the market whose physical form is a powder, bar or liquid, as DSLD
  gives them.

The first line is {"meta": {...}} with each download's release. Python's standard library only.
"""
import csv
import io
import json
import os
import re
import sys
import zipfile

csv.field_size_limit(10**9)

DSLD_FORMS = {'powder', 'bar', 'liquid'}


def usda(zip_path, categories, nutrients, out):
    with zipfile.ZipFile(zip_path) as z:
        names = z.namelist()

        def rows(name):
            path = next(n for n in names if n.endswith('/' + name))
            return csv.DictReader(io.TextIOWrapper(z.open(path), encoding='utf-8', newline=''))

        release = re.search(r'(\d{4}-\d{2}-\d{2})', names[0])
        branded = {}
        for r in rows('branded_food.csv'):
            if (r.get('market_country') or 'United States') != 'United States':
                continue
            if r.get('branded_food_category') not in categories or not (r.get('ingredients') or '').strip():
                continue
            try:
                serving = float(r['serving_size']) if r.get('serving_size') else None
            except ValueError:
                serving = None
            branded[int(r['fdc_id'])] = {
                'gtinUpc': r.get('gtin_upc') or '',
                'brandOwner': r.get('brand_owner') or '',
                'brandName': r.get('brand_name') or '',
                'ingredients': r.get('ingredients') or '',
                'servingSize': serving,
                'servingSizeUnit': r.get('serving_size_unit') or '',
                'householdServingFullText': r.get('household_serving_fulltext') or '',
                'foodCategory': r.get('branded_food_category') or '',
                'marketCountry': r.get('market_country') or '',
                'availableDate': r.get('available_date') or '',
                'modifiedDate': r.get('modified_date') or '',
                'discontinuedDate': r.get('discontinued_date') or '',
            }

        # The newest record for each barcode: FoodData Central keeps every past one.
        newest = {}
        for r in rows('food.csv'):
            fid = int(r['fdc_id'])
            b = branded.get(fid)
            if b is None:
                continue
            gtin = re.sub(r'\D', '', b['gtinUpc']).lstrip('0')
            if not gtin:
                continue
            food = {'fdcId': fid, 'dataType': 'Branded', 'description': r.get('description') or '', 'publishedDate': r.get('publication_date') or '', **b}
            kept = newest.get(gtin)
            if kept is None or (food['publishedDate'], fid) > (kept['publishedDate'], kept['fdcId']):
                newest[gtin] = food
        del branded
        foods = {f['fdcId']: dict(f, foodNutrients=[]) for f in newest.values()}
        del newest

        for r in rows('food_nutrient.csv'):
            f = foods.get(int(r['fdc_id']))
            if f is None:
                continue
            nid = int(r['nutrient_id'])
            if nid in nutrients:
                try:
                    f['foodNutrients'].append({'nutrientId': nid, 'value': float(r['amount'])})
                except ValueError:
                    pass

    n = 0
    for f in foods.values():
        if any(x['nutrientId'] == 1003 and x['value'] > 0 for x in f['foodNutrients']):
            out.write(json.dumps({'usda': f}) + '\n')
            n += 1
    return {'release': release.group(1) if release else None, 'records': n}


def dsld(zip_path, out):
    n = 0
    newest = None
    with zipfile.ZipFile(zip_path) as z:
        for info in z.infolist():
            if not info.filename.endswith('.json'):
                continue
            try:
                label = json.loads(z.read(info))
            except ValueError:
                continue
            if isinstance(label, list):
                label = label[0] if label else None
            if not isinstance(label, dict) or 'id' not in label or label.get('offMarket'):
                continue
            form = ((label.get('physicalState') or {}).get('langualCodeDescription') or '').lower()
            if form not in DSLD_FORMS:
                continue
            stamp = '%04d-%02d-%02d' % info.date_time[:3]
            newest = max(newest or stamp, stamp)
            out.write(json.dumps({'dsld': label}) + '\n')
            n += 1
    return {'release': newest, 'records': n}


def main():
    usda_zip, dsld_zip, categories_path, out_path, nutrient_ids = sys.argv[1:6]
    categories = set(json.load(open(categories_path)))
    nutrients = {int(n) for n in nutrient_ids.split(',')}
    with open(out_path + '.tmp', 'w') as body:
        u = usda(usda_zip, categories, nutrients, body)
        print('USDA', u, file=sys.stderr)
        d = dsld(dsld_zip, body)
        print('DSLD', d, file=sys.stderr)
    with open(out_path, 'w') as out, open(out_path + '.tmp') as body:
        out.write(json.dumps({'meta': {'usda': u, 'dsld': d}}) + '\n')
        for line in body:
            out.write(line)
    os.remove(out_path + '.tmp')


if __name__ == '__main__':
    main()
