# How swaps are picked

A swap is a product of the same kind as yours that scores better and never worse.
Swaps rank by price, never by who pays: there is no affiliate program set up, and the order would not change if there were.
Once a program approves us, its store buttons carry a "Paid link" label and the screen says so; Amazon is never a store.
The scores themselves are in [methodology.md](methodology.md); the numbers below live in `rules` in [catalog/catalog.json](../catalog/catalog.json).

## Which products get swaps

Bars, powders, shakes and pre-workouts.
A food is a shake when it is a drink: its name says shake, drink or smoothie, or its serving is a bottle, a can, a carton or fluid ounces.
A supplement is a pre-workout when its label names at least two pre-workout ingredients, such as caffeine, beta-alanine or citrulline.
A food needs a protein source on its label, because swaps keep the protein form.

## What a swap must beat

For a bar, powder or shake:

- The same category and the same protein form: dairy (any milk protein), plant (only plant proteins), or other (egg, beef or collagen with no milk protein).
- A higher Clean score than yours, with your avoid list, and at least 50, so the fix is never a bad score.
- A Gains score at least as high as yours.

For a pre-workout:

- A Clean score at least as high as yours, and at least 50.
- More safety checks passed than yours.
- No banned stimulant.

A product is never offered as a swap for itself.

## Priced picks

The catalog holds 100 products: 34 bars, 36 powders (22 dairy, 12 plant, 2 other), 14 shakes and 16 pre-workouts.
Each has its label from USDA FoodData Central or NIH DSLD, its store page, its pack, and the day its price was read by hand from that page.
A label must print every line Clean deducts for (added sugars, saturated fat, sodium and ingredients), because a missing line could only flatter its score.
An everyday food, under 5 g of protein per 100 kcal, is scored per 100 g, so its label also needs its calories, sugars, saturated fat and sodium per 100 g.

Priced picks rank by price per gram of protein, then Clean, then Gains; pre-workouts rank by price per serving.
A pick must be in stock.
A price over 30 days old is shown as old, in amber, with the day it was read; over 60 days, the pick leaves the swaps until its price is checked again.
Prices are re-checked every week (`npm run prices:stale` in `worker/` lists those over 7 days old).

## Picks with no price yet

Cleaner products from the label databases that pass the same tests are listed under the priced picks, at most 50, best Clean first, then Gains.
They come from the public bulk downloads of USDA FoodData Central and NIH DSLD, rebuilt when either publishes a release.
The API scores them with the current rules, and the phone scores them again with your avoid list.
A candidate built before rules 1.3 has no per-100 g values, so an everyday food among them has no Clean score until the next rebuild, and is not offered.
Their button opens a web search, since no store price has been checked.

## What we record

Tapping a store or search button records a "swap made" on the phone: the two barcodes and the time, at most once a day for a pair.
It is the intent to buy, never a purchase, and Delete my data removes it.
