# The golden set

The golden set pins both scores to 100 real products: 64 bars and 36 powders sold in the US.
Every expected score was worked out independently of the app's code, and `src/core/__tests__/golden.test.ts` fails if the app ever scores one of them differently.
The method itself, with every rule, number and source, is in [methodology.md](methodology.md).
How swaps are picked is in [swaps.md](swaps.md).

## Where the products come from

Each product's barcode, serving size, nutrients and ingredient list come from [USDA FoodData Central](https://fdc.nal.usda.gov) Branded Foods, which is in the public domain.
The FDC ID of each record is in `src/core/__fixtures__/golden.json`.
FoodData Central gives nutrients per 100 g, so per-serving numbers are per 100 g times the serving size, rounded the way a US label rounds them (21 CFR 101.9).
Protein and sugars round to the gram, calories to 5 or 10, fat to the half gram under 5 g, and sodium to 5 or 10 mg.
The test checks this rounding for every product, from the stored per-100 g values.

Thirty products are milestone 1's golden file, chosen to cover every Gains rule.
The other seventy were picked by a fixed, seeded script from FoodData Central's bars and powders, so that every default Clean rule and every avoid-list rule is hit several times.
Within each rule, the script took at most one product per brand and never the same label twice.
One pick, a beef protein bar, was swapped for another bar while beef protein isolate had no quality band; its label is now a unit test in `src/core/__tests__/gains.test.ts`.

Since rules 1.3, 8 of the 100 are everyday foods, under 5 g of protein per 100 kcal, scored per 100 g with the Nutri-Score 2023 formula; C1 to C3 apply only to the other 92.

| Rule | Deducts for | Products |
|---|---|---|
| C1 | added sugars | 31 |
| C2 | saturated fat | 63 |
| C3 | sodium | 61 |
| C4 | dyes | 11 |
| C5 | Red No. 3 | 4 |
| C6 | titanium dioxide | 6 |
| C7 | sweeteners | 60 |

| Avoid list | Matches | Products |
|---|---|---|
| C8 | erythritol | 12 |
| C9 | sugar alcohols | 6 |
| C10 | seed oils | 44 |
| C11 | carrageenan | 13 |

12 products have a nutrient that is not on record.
11 have no added-sugar line, so their total sugars count instead, as rules 1.3 says.
One has no saturated fat line, so the test also covers how a gap is handled: it takes nothing off and is listed.

## How the expected values were worked out

The expected values come from a separate worksheet, not from the app.
- The protein sources were read off each ingredient list by a person, in label order.
- A blend's name is not a source; its parts in brackets are ("milk protein blend (whey protein isolate, ...)" is whey first).
- Collagen counts wherever it is listed; gelatin counts only when it is the first protein source on the label.
- Peanut flour counts as nut protein, watermelon seed or sacha inchi powder as seed protein, and beef protein isolate in the 50 percent band.
- Whole nuts, seeds, grains and dates are not protein sources, even when they add a few grams.
- The arithmetic, the label rounding and the ingredient matching for every Clean rule were written again from the method text, with their own term lists.
- A seed oil counts wherever the label names it, including inside an oil group such as "vegetable oils (palm, soybean)".
- The everyday foods' formula points and where they land on 0 to 100 came from a separate script that applies the published Nutri-Score 2023 tables to each record's per-100 g values, written for the rules 1.3 review, not from the app.

Where the worksheet and the app first disagreed, each case was read against the label and the method, and whichever side was wrong was fixed.
That review found three gaps in the app (blend names read as a source, two seed proteins missed, rapeseed inside an oil group missed) and two in the worksheet (seed oils inside oil groups, and listing oils in label order).

For every product the test checks:
- the label rounding of added sugars, saturated fat, sodium and sugar alcohols, and that the per-100 g values the everyday score reads are the record's own;
- the main protein source, quality factor, raw score, cap and Gains score;
- the Clean score and exactly which rules deduct, with how many points, and for an everyday food its formula points and where they land on 0 to 100;
- which avoid-list rules match and what they found, that they never change the standard score, and that each pick takes 5 points off your own score.

## Worked examples

### Gains: the test-link products

The Maestro test opens these two products through a test link and checks the Gains score shown.

**Quest Coconut Cashew bar** (`0888849000470`): 20 g protein, 190 kcal; milk protein isolate, then whey protein isolate.

| Step | Working | Result |
|---|---|---|
| Q | milk 1.0 and whey 1.0, weighted 2:1 | 1.0 |
| Pc | 20 x 1.0 | 20 g |
| Density | 100 x 20 / 190 = 10.53 g; (10.53 - 5) / 13 x 50 | 21.26 |
| Per serving | (20 - 10) / 15 x 30 | 20.00 |
| Leucine | 20 x 8.7% = 1.74 g; (1.74 - 1.0) / 1.5 x 20 | 9.87 |
| Raw | 21.26 + 20.00 + 9.87 | 51.13 |
| Bar scale | 51.13 / 60 x 100 = 85.2 | **85** |

**Optimum Nutrition Gold Standard 100% Whey** (`0748927028669`): 24 g protein, 120 kcal; whey protein isolate first.

| Step | Working | Result |
|---|---|---|
| Q | whey | 1.0 |
| Density | 100 x 24 / 120 = 20 g, above 18 | 50.00 |
| Per serving | (24 - 10) / 15 x 30 | 28.00 |
| Leucine | 24 x 10.8% = 2.59 g, above 2.5 | 20.00 |
| Raw | 50 + 28 + 20 | 98.00 |
| Powder scale | 98 / 100 x 100 | **98** |

### Clean: BSN Banana Flavored Syntha-6 Ultra Premium Protein Matrix Protein Powder Drink Mix, Banana

Barcode `834266007356`, a 47 g scoop.
FoodData Central gives 4.26 g saturated fat and 383 mg sodium per 100 g, which round to 2 g and 180 mg on a 47 g label.

| Rule | On the label | Level or match | Points |
|---|---|---|---|
| C1 added sugars | 1 g | low, at most 2.5 g | 0 |
| C2 saturated fat | 2 g | medium, between 1 g and 4 g | −5 |
| C3 sodium | 180 mg | medium, between 115 mg and 460 mg | −3 |
| C4 dyes | "YELLOW 5" | Yellow 5 | −10 |
| C5 and C6 | not listed | none | 0 |
| C7 sweeteners | "SUCRALOSE, ACESULFAME POTASSIUM" | sucralose, acesulfame K | −5 |
| Standard score | 100 − 5 − 3 − 10 − 5 | | **77** |
| C10 seed oils, if picked | "SUNFLOWER CREAMER (SUNFLOWER OIL, ...)" | sunflower oil | −5 |
| Your score with seed oils picked | 77 − 5 | | **72** |

Its Gains score is 65. The glutamine peptides in its protein blend set the 70 cap, which does not bite at 65.

## Gains, all 100 products

Q is the quality factor and Raw the score on one scale before bars are stretched; Cap is the 70 cap for added amino acids or creatine.

| # | Product | Barcode | Type | Protein g | kcal | Sources (hand) | Q | Raw | Cap | Gains |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Quest Birthday Cake Protein Bar, Birthday Cake | 888849005956 | bar | 20 | 180 | milk + whey | 1.000 | 53.4 | - | **89** |
| 2 | One Almond Bliss Flavored Protein Bar, Almond Bliss | 788434107952 | bar | 20 | 240 | milk + whey | 1.000 | 42.7 | - | **71** |
| 3 | Pure Protein Bars, Chocolate Peanut Caramel | 749826348414 | bar | 20 | 190 | milk + whey | 1.000 | 51.1 | - | **85** |
| 4 | Barebells Caramel-Cashew Protein Bar, Caramel-Cashew | 850000429093 | bar | 20 | 200 | casein + whey | 1.000 | 47.0 | - | **78** |
| 5 | Built Coconut Puff Protein Bars, Coconut Puff | 840229302093 | bar | 17 | 140 | collagen + whey | 0.333 | 0.0 | - | **0** |
| 6 | RXBAR 12 g. Protein Bar, Apple Cinnamon | 857777004171 | bar | 12 | 210 | egg | 1.000 | 6.7 | - | **11** |
| 7 | Kind Almond Butter Dark Chocolate Protein Bars, Almond Butter Dark Chocolate | 602652276927 | bar | 12 | 230 | soy + milk | 0.933 | 2.4 | - | **4** |
| 8 | No Cow Blueberry Cobbler Flavored Protein Bar, Blueberry Cobbler | 852346005023 | bar | 22 | 190 | rice + pea | 0.800 | 39.7 | - | **66** |
| 9 | Aloha Chocolate Chip Cookie Dough Organic Protein Bars, Chocolate Chip Cookie Dough | 842096106118 | bar | 14 | 240 | rice + seed | 0.500 | 0.3 | - | **0** |
| 10 | think! Brownie Crunch High Protein Bars, Brownie Crunch | 753656709529 | bar | 20 | 230 | soy + casein | 0.933 | 34.1 | - | **57** |
| 11 | Atkins Chocolate Peanut Butter Flavored Protein Meal Bars, Chocolate Peanut Butter | 637480025027 | bar | 16 | 240 | soy + collagen | 0.600 | 1.2 | - | **2** |
| 12 | Gatorade Cookies And Creme Protein Bars, Cookies And Creme | 052000053654 | bar | 20 | 350 | whey + milk | 1.000 | 38.2 | - | **64** |
| 13 | Larabar Peanut Butter Chocolate Chip Bars, Peanut Butter Chocolate Chip | 021908122854 | bar | 5 | 220 | none listed | 0.800 | 0.0 | - | **0** |
| 14 | Perfect Bar Almond Butter Protein Bars, Almond Butter | 855569210083 | bar | 13 | 320 | milk + egg | 1.000 | 7.7 | - | **13** |
| 15 | MET-Rx Protein Plus Protein Bar, Chocolate Chocolate Chunk | 786560581974 | bar | 32 | 310 | whey + casein | 1.000 | 70.5 | yes | **70** |
| 16 | Now Whey Protein Isolate 25 g Protein Powder, Unflavored, Unflavored | 733739021748 | powder | 25 | 110 | whey | 1.000 | 100.0 | - | **100** |
| 17 | Isopure Zero Carb Protein Powder, Unflavored, Unflavored | 089094022990 | powder | 25 | 100 | whey | 1.000 | 100.0 | - | **100** |
| 18 | Pure Protein Protein Powder | 749826579481 | powder | 25 | 160 | whey | 1.000 | 90.9 | - | **91** |
| 19 | Quest Protein Powder, Chocolate Milkshake | 888849002566 | powder | 23 | 110 | whey + casein + milk | 1.000 | 95.8 | - | **96** |
| 20 | Muscle Milk Protein Powder, Chocolate | 660726593202 | powder | 20 | 160 | casein + milk | 1.000 | 56.6 | - | **57** |
| 21 | Now Pea Protein 24 g Protein Powder, Pure Unflavored, Pure Unflavored | 733739021328 | powder | 24 | 120 | pea | 0.800 | 70.1 | - | **70** |
| 22 | Growing Naturals Brown Rice Protein Powder, Chocolate | 815211010003 | powder | 24 | 120 | rice | 0.500 | 33.3 | - | **33** |
| 23 | Now Organic Hemp Protein Powder | 733739059611 | powder | 15 | 120 | hemp | 0.500 | 5.5 | - | **5** |
| 24 | Bob'S Red Mill Gluten Free Soy Protein Powder | 039978002525 | powder | 16 | 70 | soy | 0.900 | 60.0 | - | **60** |
| 25 | Orgain Plant Based Protein Powder, Chocolate | 851770003872 | powder | 20 | 150 | pea + rice | 0.800 | 39.4 | - | **39** |
| 26 | MET-Rx Meal Replacement Protein Powder, Extreme Chocolate | 786560187060 | powder | 36 | 250 | milk + casein + whey + egg | 1.000 | 86.2 | yes | **70** |
| 27 | Gatorade Chocolate Flavored Whey Protein Powder, Chocolate | 052000069617 | powder | 20 | 270 | whey + milk | 1.000 | 44.7 | - | **45** |
| 28 | Bob'S Red Mill Almond Protein Powder, Almond | 039978006554 | powder | 20 | 180 | nut | 0.500 | 7.5 | - | **7** |
| 29 | Muscle Milk High Protein Gainer Powder Drink Mix | 660726500422 | powder | 16 | 320 | milk + casein + whey | 1.000 | 17.2 | yes | **17** |
| 30 | Humann Protein Powder Drink Mix, Chocolate | 813188020445 | powder | 20 | 130 | casein + whey | 1.000 | 67.7 | - | **68** |
| 31 | ON Deliciously Whipped Protein Snack | 748927055726 | bar | 20 | 240 | milk + whey | 1.000 | 42.7 | - | **71** |
| 32 | Optimum Nutrition Chocolate Frosted Donut Protein Cake Bites, Chocolate Frosted Donut | 748927959277 | bar | 20 | 220 | whey + milk | 1.000 | 51.2 | - | **85** |
| 33 | BSN Birthday Cake Remix Flavored Protein Crisp Packed Bars, Birthday Cake Remix | 834266909650 | bar | 20 | 230 | whey + milk | 1.000 | 49.7 | - | **83** |
| 34 | GNC Confetti Cake Blondie Protein, Confetti Cake | 048107244569 | bar | 15 | 170 | soy + whey | 0.933 | 20.7 | - | **35** |
| 35 | Alani Confetti Cake Fit Snacks Protein Bar, Confetti Cake | 810030510161 | bar | 16 | 170 | whey + soy | 0.967 | 36.4 | - | **61** |
| 36 | Chef Robert Irvine's FitCrunch Strawberry Strudel High Protein Baked Bars, Strawberry Strudel | 817719022151 | bar | 16 | 190 | whey + soy | 0.967 | 32.7 | - | **55** |
| 37 | FitCrunch Peanut Butter and Jelly High Protein Baked Bars, Peanut Butter and Jelly | 817719021147 | bar | 16 | 190 | whey + soy | 0.967 | 32.7 | - | **55** |
| 38 | Lindoranutrition Oatmeal Cinnamon Raisin Flavored Protein Bar, Oatmeal Cinnamon Raisin | 882178400116 | bar | 10 | 160 | casein + soy | 0.967 | 4.0 | - | **7** |
| 39 | Finish First Pumpkin Pie Protein Powder Drink Mix, Pumpkin Pie | 834266008957 | powder | 22 | 200 | whey + casein | 1.000 | 65.4 | yes | **65** |
| 40 | EAS Pure Whey Protein Powder, Strawberry | 791083647366 | powder | 30 | 170 | whey | 1.000 | 98.6 | - | **99** |
| 41 | BSN Banana Flavored Syntha-6 Ultra Premium Protein Matrix Protein Powder Drink Mix, Banana | 834266007356 | powder | 22 | 200 | whey + casein | 1.000 | 65.4 | yes | **65** |
| 42 | FitCrunch Peanut Butter Blast Loaded Protein Cookie Bar, Peanut Butter Blast | 817719022045 | bar | 22 | 360 | soy + whey | 0.933 | 30.4 | - | **51** |
| 43 | Lindora Nutrition Chocolate Mint Protein Bar, Chocolate Mint | 882178400031 | bar | 10 | 150 | casein + milk | 1.000 | 6.4 | - | **11** |
| 44 | Finish First Mint Mint Chocolate Chocolate Chip Flavored Protein Crisp Bars, Mint Mint Chocolate Chocolate Chip | 834266908929 | bar | 20 | 230 | whey + milk | 1.000 | 49.7 | - | **83** |
| 45 | Gatorade Peanut Butter Chocolate Flavored Protein Bar, Peanut Butter Chocolate | 052000010121 | bar | 20 | 350 | whey + milk | 1.000 | 38.2 | - | **64** |
| 46 | THE Best BAR Ever Dark Chocolate Peanut Butter Protein Bar, Dark Chocolate Peanut Butter | 855246005438 | bar | 15 | 240 | whey + milk | 1.000 | 23.1 | - | **38** |
| 47 | Anabar White Chocolate Cinnamon Swirl Crunch Protein-packed Candy Bar, White Chocolate Cinnamon Swirl Crunch | 787790711353 | bar | 20 | 280 | whey + milk | 1.000 | 43.7 | - | **73** |
| 48 | Perfect BAR Salted Caramel Protein Bar, Salted Caramel | 855569110925 | bar | 12 | 310 | milk + egg | 1.000 | 4.6 | - | **8** |
| 49 | Nugo Chocolate Coconut Protein Bars, Chocolate Coconut | 691535528024 | bar | 10 | 200 | soy | 0.900 | 0.0 | - | **0** |
| 50 | Promax Double Fudge Brownie Flavored Protein Bar, Double Fudge Brownie | 743659125945 | bar | 20 | 280 | soy + whey | 0.933 | 28.5 | - | **48** |
| 51 | Meijer Nut & Salted Caramel Protein Chewy Bars, Nut & Salted Caramel | 708820502994 | bar | 10 | 180 | milk + soy | 0.967 | 1.4 | - | **2** |
| 52 | Eatpastry Chocolate Chip Protein Cookie Dough, Chocolate Chip | 895430002232 | bar | 5 | 180 | pea | 0.800 | 0.0 | - | **0** |
| 53 | Power Crunch Key Lime Pie Protein Energy Bars, Key Lime Pie | 644225730146 | bar | 13 | 220 | whey + milk | 1.000 | 14.9 | - | **25** |
| 54 | Kind Peanut Butter Banana Dark Chocolate Breakfast Protein Bars, Peanut Butter Banana Dark Chocolate | 602652204074 | bar | 8 | 220 | soy + nut | 0.800 | 0.0 | - | **0** |
| 55 | ONE Vanilla Latte Coffee Shop Protein Bars, Vanilla Latte | 788434102711 | bar | 20 | 220 | milk + whey | 1.000 | 45.6 | - | **76** |
| 56 | Jimmy! Caramel, Chocolate, Nut Protein Bar, Caramel, Chocolate, Nut | 856663007203 | bar | 25 | 260 | soy + whey | 0.933 | 51.3 | - | **85** |
| 57 | Vital Proteins Stay Vital Collagen 8 g, Protein 13 g, Sugar 4 g, Fiber 11 g Bar, Brownie Sea Salt, Brownie Sea Salt | 850013279913 | bar | 13 | 190 | collagen + nut | 0.167 | 0.0 | - | **0** |
| 58 | Zoneperfect High Protein Bars, Banana Nut Crunch | 638102668783 | bar | 20 | 230 | soy | 0.900 | 31.7 | - | **53** |
| 59 | Optimum Nutrition Chocolate Raspberry Creme Protein Wafers, Chocolate Raspberry Creme | 748927061079 | bar | 15 | 190 | casein + whey | 1.000 | 23.6 | - | **39** |
| 60 | think! S'mores Protein+ 150 Calorie Bar, S'mores | 753656713021 | bar | 10 | 150 | soy + whey | 0.933 | 4.7 | - | **8** |
| 61 | Skinny Jimmy! Chocolate Peanut Butter High Protein Bar, Chocolate Peanut Butter | 855065004957 | bar | 6 | 100 | soy + whey | 0.933 | 2.3 | - | **4** |
| 62 | Annie's Peanut Butter Cookie Dough Protein Bar, Peanut Butter | 013562110483 | bar | 6 | 140 | whey + milk | 1.000 | 0.0 | - | **0** |
| 63 | Bulletproof Peanut Butter Chocolate Chip Protein Crisp Bar, Peanut Butter Chocolate Chip | 815709020927 | bar | 11 | 160 | pea + nut | 0.800 | 1.9 | - | **3** |
| 64 | FitCrunch Caramel Peanut Whey Protein Baked Bars, Caramel Peanut | 839138002668 | bar | 30 | 380 | whey + milk | 1.000 | 61.1 | - | **100** |
| 65 | Sinister Labs Peanut Butter Crunch Flavor Double Layer High Protein Crunch Bars, Peanut Butter Crunch | 853698007338 | bar | 30 | 350 | whey + soy | 0.967 | 62.6 | - | **100** |
| 66 | NOW Pea Protein 25 g Protein Powder, Vanilla Toffee, Vanilla Toffee | 733739021342 | powder | 25 | 140 | pea | 0.800 | 66.0 | - | **66** |
| 67 | Premier Protein Protein 25g Plant-based Powder | 643843801429 | powder | 25 | 150 | pea + rice | 0.800 | 62.4 | - | **62** |
| 68 | Gatorade Almond Butter Flavored Whey Protein with Almond Butter Protein Bars, Almond Butter | 052000016161 | bar | 20 | 220 | whey + milk | 1.000 | 51.2 | - | **85** |
| 69 | Jimmy! Chocolate Peanut Butter Clean Protein Bar, Chocolate Peanut Butter | 856663007265 | bar | 18 | 270 | soy + whey | 0.933 | 21.3 | - | **35** |
| 70 | Alani NU Peanut Butter Brownie Flavored Whey Protein Powder, Peanut Butter Brownie | 850645008103 | powder | 23 | 120 | whey | 1.000 | 95.8 | - | **96** |
| 71 | Orgain S'mores Protein 10g Snack Bar, S'mores | 851770006378 | bar | 10 | 150 | rice + pea | 0.800 | 1.3 | - | **2** |
| 72 | GNC 100% Whey Protein 24 g Powder, Galactic Cookies & Cream, Galactic Cookies & Cream | 048107244194 | powder | 24 | 160 | whey | 1.000 | 86.5 | - | **86** |
| 73 | Greenwise Vanilla Whey Protein Powder, Vanilla | 041415685772 | powder | 15 | 80 | whey | 1.000 | 68.3 | - | **68** |
| 74 | Ready Nutrition Vanilla 100% Whey Ready Protein Powder, Vanilla | 847644006100 | powder | 25 | 120 | whey | 1.000 | 100.0 | - | **100** |
| 75 | Garden OF Life Raw Organic Plant-based Protein 22 g Clean & Complete Powder, Chocolate, Chocolate | 658010116145 | powder | 22 | 140 | pea + rice | 0.800 | 51.8 | - | **52** |
| 76 | Sprout Living Simple Watermelon Seed Protein, Watermelon | 852457007404 | powder | 12 | 100 | seed | 0.500 | 3.8 | - | **4** |
| 77 | Jimmy! Immune Citrus Burst Protein Bar, Immune Citrus Burst | 850003833484 | bar | 9 | 180 | soy + milk | 0.933 | 0.0 | - | **0** |
| 78 | Vital Proteins Unsweetened Plant Protein Powder | 0810089955326 | powder | 20 | 110 | pea + legume | 0.800 | 54.3 | - | **54** |
| 79 | Unite Milk Tea Protein Bar Double Tea, Milk Tea | 858872007715 | bar | 10 | 190 | whey | 1.000 | 2.1 | - | **3** |
| 80 | NO COW Key Lime Pie Dipped Protein Bars, Key Lime Pie | 810039121238 | bar | 20 | 200 | rice + pea | 0.800 | 29.7 | - | **49** |
| 81 | Quest Birthday Cake Protein Bars, Birthday Cake | 888849006687 | bar | 20 | 180 | milk + whey | 1.000 | 53.4 | - | **89** |
| 82 | Garden OF Life Organic Plant-based Performance Protein 20 g Bars, Chocolate Mint, Chocolate Mint | 658010119092 | bar | 20 | 260 | pea | 0.800 | 22.0 | - | **37** |
| 83 | think! Lemon Delight High Protein Bars, Lemon Delight | 753656712970 | bar | 20 | 230 | soy + whey | 0.933 | 34.1 | - | **57** |
| 84 | FitCrunch Milk & Cookies Whey Protein Baked Bars, Milk & Cookies | 817719021598 | bar | 30 | 390 | whey + soy | 0.967 | 59.4 | - | **99** |
| 85 | Thinkthin Cookies and Creme High Protein Bars, Cookies and Creme | 753656709222 | bar | 20 | 220 | whey + soy | 0.967 | 48.7 | - | **81** |
| 86 | GNC Marvel, 100% Whey Protein 24g Powder, High-flying S'mores, High-flying S'mores | 048107244262 | powder | 24 | 150 | whey | 1.000 | 90.3 | - | **90** |
| 87 | Fiber ONE Caramel Nut Protein Chewy Bars, Caramel Nut | 016000411494 | bar | 6 | 130 | soy + whey | 0.933 | 0.0 | - | **0** |
| 88 | Finish First Strawberry Milkshake Flavored Protein Powder Drink Mix, Strawberry Milkshake | 834266004492 | powder | 24 | 150 | whey + casein | 1.000 | 90.3 | - | **90** |
| 89 | Vega Plant-based Protein 20 g Real Food Smoothie Drink Mix, Chocolate Peanut Butter Blast, Chocolate Peanut Butter Blast | 838766001159 | powder | 20 | 170 | pea + nut | 0.800 | 34.6 | - | **35** |
| 90 | Naturesplus Chocolate Flavored High Protein Energy Meal, Chocolate | 097467045705 | powder | 14 | 100 | soy + rice | 0.800 | 26.2 | - | **26** |
| 91 | Orgain Organic Protein Powder, Peanut Butter Cup, Peanut Butter Cup | 851770008662 | powder | 21 | 150 | pea + rice | 0.800 | 44.0 | - | **44** |
| 92 | Healthy Skoop Mocha Plant-powered Energy Protein with Caffeine, Mocha | 855286004880 | powder | 16 | 110 | pea + rice | 0.800 | 32.9 | - | **33** |
| 93 | Optimum Nutrition Vanilla Creme Protein Wafers, Vanilla Creme | 748927961058 | bar | 15 | 200 | milk + whey | 1.000 | 23.7 | - | **39** |
| 94 | Meijer Chocolate Chip Granola Protein-rich Bars, Chocolate Chip Granola | 719283232731 | bar | 17 | 190 | soy + whey | 0.933 | 26.7 | - | **45** |
| 95 | Wella BAR Almond Sour Cherry Almond Butter & Honey Chilled Organic Protein Bar, Almond Sour Cherry; Almond Butter & Honey | 0759035902062 | bar | 8 | 200 | milk | 1.000 | 0.0 | - | **0** |
| 96 | RXBAR 7g. Protein Bar, Peanut Butter Chocolate | 859162007477 | bar | 7 | 130 | egg | 1.000 | 1.5 | - | **2** |
| 97 | Finish First Chocolate Cake Batter Syntha-6 Protein Powder Drink Mix, Chocolate Cake Batter | 834266006427 | powder | 22 | 200 | whey + casein | 1.000 | 65.4 | yes | **65** |
| 98 | BSN Chocolate Peanut Butter Flavored Syntha-6 Ultra Premium Protein Matrix Protein Powder Drink Mix, Chocolate Peanut Butter | 834266007455 | powder | 22 | 200 | whey + casein | 1.000 | 65.4 | yes | **65** |
| 99 | Zego Organic Plant Protein | 850173005926 | powder | 17 | 110 | seed | 0.500 | 13.0 | - | **13** |
| 100 | Nutrativa Chocolate Caramel Almond Whey Protein Bar, Caramel Almond Chocolate | 850379000046 | bar | 17 | 180 | whey + milk | 1.000 | 42.2 | - | **70** |

## Clean, all 100 products

Amounts are per serving, as the label prints them; "(total sugars)" marks a label with no added-sugar line, whose total sugars count instead.
Deductions show the rule, its points and the level or what was found.
An everyday food's per-serving amounts are shown but not scored: its row starts with its formula points per 100 g and where they land on 0 to 100, which is where its score starts.
Avoid-list matches never change this score; they only change your own score when you pick them.

| # | Product | Added sugars g | Saturated fat g | Sodium mg | Deductions | Clean | Avoid-list matches |
|---|---|---|---|---|---|---|---|
| 1 | Quest Birthday Cake Protein Bar, Birthday Cake | 0 | 4 | 250 | C2 −15 (high), C3 −3 (medium), C7 −5 (sucralose) | **77** | C8 erythritol |
| 2 | One Almond Bliss Flavored Protein Bar, Almond Bliss | 0 | 7 | 115 | C2 −15 (high), C7 −5 (sucralose) | **80** | none |
| 3 | Pure Protein Bars, Chocolate Peanut Caramel | 2 (total sugars) | 3.5 | 180 | C2 −5 (medium), C3 −3 (medium), C7 −5 (sucralose) | **87** | C11 carrageenan |
| 4 | Barebells Caramel-Cashew Protein Bar, Caramel-Cashew | 0 | 4 | 50 | C2 −15 (high), C7 −5 (sucralose, acesulfame K) | **80** | C10 sunflower oil, peanut oil |
| 5 | Built Coconut Puff Protein Bars, Coconut Puff | 6 | 1.5 | 90 | C1 −10 (medium), C2 −5 (medium) | **85** | none |
| 6 | RXBAR 12 g. Protein Bar, Apple Cinnamon | 0 | 1 | 125 | C3 −3 (medium) | **97** | none |
| 7 | Kind Almond Butter Dark Chocolate Protein Bars, Almond Butter Dark Chocolate | 6 | 3.5 | 110 | C1 −10 (medium), C2 −5 (medium) | **85** | none |
| 8 | No Cow Blueberry Cobbler Flavored Protein Bar, Blueberry Cobbler | 0 | 1 | 160 | C3 −3 (medium), C7 −5 (stevia, monk fruit) | **92** | C8 erythritol |
| 9 | Aloha Chocolate Chip Cookie Dough Organic Protein Bars, Chocolate Chip Cookie Dough | 4 | 2.5 | 105 | C1 −10 (medium), C2 −5 (medium) | **85** | C10 sunflower oil |
| 10 | think! Brownie Crunch High Protein Bars, Brownie Crunch | 0 | 3 | 190 | C2 −5 (medium), C3 −3 (medium) | **92** | C10 sunflower oil |
| 11 | Atkins Chocolate Peanut Butter Flavored Protein Meal Bars, Chocolate Peanut Butter | 0 | 8 | 260 | C2 −15 (high), C3 −3 (medium), C7 −5 (sucralose) | **77** | C10 peanut oil |
| 12 | Gatorade Cookies And Creme Protein Bars, Cookies And Creme | 29 | 10 | 200 | C1 −25 (high), C2 −15 (high), C3 −3 (medium) | **57** | C10 soybean oil |
| 13 | Larabar Peanut Butter Chocolate Chip Bars, Peanut Butter Chocolate Chip | 4 | 3 | 70 | per 100 g: 18 formula points, 25 on 0 to 100 | **25** | none |
| 14 | Perfect Bar Almond Butter Protein Bars, Almond Butter | 12 | 1.5 | 45 | per 100 g: 13 formula points, 42 on 0 to 100 | **42** | none |
| 15 | MET-Rx Protein Plus Protein Bar, Chocolate Chocolate Chunk | 1 (total sugars) | 7 | 95 | C2 −15 (high), C7 −5 (sucralose) | **80** | C10 canola oil, C11 carrageenan |
| 16 | Now Whey Protein Isolate 25 g Protein Powder, Unflavored, Unflavored | 0 | 0 | 45 | none | **100** | none |
| 17 | Isopure Zero Carb Protein Powder, Unflavored, Unflavored | 0 | not on record | 160 | C3 −3 (medium) | **97** | none |
| 18 | Pure Protein Protein Powder | 2 (total sugars) | 1.5 | 100 | C2 −5 (medium), C7 −5 (sucralose, acesulfame K) | **90** | none |
| 19 | Quest Protein Powder, Chocolate Milkshake | 1 (total sugars) | 0 | 170 | C3 −3 (medium), C7 −5 (sucralose, stevia) | **92** | none |
| 20 | Muscle Milk Protein Powder, Chocolate | 2 (total sugars) | 2 | 105 | C2 −5 (medium), C7 −5 (sucralose, acesulfame K) | **90** | C10 sunflower oil, canola oil, C11 carrageenan |
| 21 | Now Pea Protein 24 g Protein Powder, Pure Unflavored, Pure Unflavored | 0 | 0 | 320 | C3 −3 (medium) | **97** | none |
| 22 | Growing Naturals Brown Rice Protein Powder, Chocolate | 2 (total sugars) | 0 | 40 | C7 −5 (stevia) | **95** | C10 sunflower oil |
| 23 | Now Organic Hemp Protein Powder | 0 | 0 | 0 | none | **100** | none |
| 24 | Bob'S Red Mill Gluten Free Soy Protein Powder | 0 | 0 | 190 | C3 −3 (medium) | **97** | none |
| 25 | Orgain Plant Based Protein Powder, Chocolate | 1 (total sugars) | 0 | 180 | C3 −3 (medium), C7 −5 (stevia) | **92** | C10 sunflower oil, C8 erythritol |
| 26 | MET-Rx Meal Replacement Protein Powder, Extreme Chocolate | 2 (total sugars) | 1.5 | 420 | C2 −5 (medium), C3 −3 (medium), C7 −5 (sucralose, acesulfame K) | **87** | C10 sunflower oil, C11 carrageenan |
| 27 | Gatorade Chocolate Flavored Whey Protein Powder, Chocolate | 25 (total sugars) | 1 | 320 | C1 −25 (high), C3 −3 (medium), C7 −5 (sucralose) | **67** | C11 carrageenan |
| 28 | Bob'S Red Mill Almond Protein Powder, Almond | 0 | 0 | 25 | none | **100** | none |
| 29 | Muscle Milk High Protein Gainer Powder Drink Mix | 3 (total sugars) | 2 | 100 | C1 −10 (medium), C2 −5 (medium), C7 −5 (sucralose, acesulfame K) | **80** | C10 sunflower oil, canola oil |
| 30 | Humann Protein Powder Drink Mix, Chocolate | 8 (total sugars) | 0.5 | 140 | C1 −10 (medium), C3 −3 (medium), C7 −5 (stevia) | **82** | none |
| 31 | ON Deliciously Whipped Protein Snack | 3 | 4 | 170 | C1 −10 (medium), C2 −15 (high), C3 −3 (medium), C4 −10 (Red 40, Yellow 5, Yellow 6, Blue 1, Blue 2), C5 −20 (Red 3), C7 −5 (sucralose) | **37** | C10 sunflower oil |
| 32 | Optimum Nutrition Chocolate Frosted Donut Protein Cake Bites, Chocolate Frosted Donut | 1 | 4.5 | 150 | C2 −15 (high), C3 −3 (medium), C4 −10 (Red 40, Yellow 5, Yellow 6, Blue 1, Blue 2), C5 −20 (Red 3), C7 −5 (sucralose) | **47** | C10 sunflower oil |
| 33 | BSN Birthday Cake Remix Flavored Protein Crisp Packed Bars, Birthday Cake Remix | 2 | 4.5 | 160 | C2 −15 (high), C3 −3 (medium), C4 −10 (Red 40, Yellow 5, Yellow 6, Blue 1), C5 −20 (Red 3), C7 −5 (sucralose) | **47** | none |
| 34 | GNC Confetti Cake Blondie Protein, Confetti Cake | 2 | 3 | 330 | C2 −5 (medium), C3 −3 (medium), C4 −10 (Red 40, Yellow 5, Yellow 6, Blue 1), C5 −20 (Red 3), C6 −10 (titanium dioxide), C7 −5 (sucralose) | **47** | C10 soybean oil |
| 35 | Alani Confetti Cake Fit Snacks Protein Bar, Confetti Cake | 1 | 4 | 210 | C2 −15 (high), C3 −3 (medium), C6 −10 (titanium dioxide), C7 −5 (sucralose) | **67** | none |
| 36 | Chef Robert Irvine's FitCrunch Strawberry Strudel High Protein Baked Bars, Strawberry Strudel | 2 | 7 | 120 | C2 −15 (high), C3 −3 (medium), C6 −10 (titanium dioxide), C7 −5 (sucralose) | **67** | C10 sunflower oil, soybean oil, C9 12 g |
| 37 | FitCrunch Peanut Butter and Jelly High Protein Baked Bars, Peanut Butter and Jelly | 2 | 4 | 200 | C2 −15 (high), C3 −3 (medium), C6 −10 (titanium dioxide), C7 −5 (sucralose) | **67** | C10 soybean oil |
| 38 | Lindoranutrition Oatmeal Cinnamon Raisin Flavored Protein Bar, Oatmeal Cinnamon Raisin | 9 | 3.5 | 40 | C1 −10 (medium), C2 −5 (medium), C6 −10 (titanium dioxide) | **75** | C10 soybean oil, canola oil |
| 39 | Finish First Pumpkin Pie Protein Powder Drink Mix, Pumpkin Pie | 1 | 1.5 | 160 | C2 −5 (medium), C3 −3 (medium), C4 −10 (Yellow 5), C7 −5 (sucralose, acesulfame K) | **77** | C10 sunflower oil |
| 40 | EAS Pure Whey Protein Powder, Strawberry | 0 | 1.5 | 180 | C2 −5 (medium), C3 −3 (medium), C4 −10 (Red 40), C7 −5 (sucralose, acesulfame K) | **77** | none |
| 41 | BSN Banana Flavored Syntha-6 Ultra Premium Protein Matrix Protein Powder Drink Mix, Banana | 1 | 2 | 180 | C2 −5 (medium), C3 −3 (medium), C4 −10 (Yellow 5), C7 −5 (sucralose, acesulfame K) | **77** | C10 sunflower oil |
| 42 | FitCrunch Peanut Butter Blast Loaded Protein Cookie Bar, Peanut Butter Blast | 8 | 9 | 350 | C1 −10 (medium), C2 −15 (high), C3 −3 (medium), C4 −10 (Red 40, Yellow 5, Yellow 6, Blue 1), C7 −5 (sucralose) | **57** | C10 soybean oil, C9 15 g |
| 43 | Lindora Nutrition Chocolate Mint Protein Bar, Chocolate Mint | 12 | 3.5 | 35 | C1 −25 (high), C2 −5 (medium), C4 −10 (Red 40, Yellow 5, Blue 1), C7 −5 (sucralose) | **55** | C10 soybean oil, C11 carrageenan |
| 44 | Finish First Mint Mint Chocolate Chocolate Chip Flavored Protein Crisp Bars, Mint Mint Chocolate Chocolate Chip | 2 | 5 | 200 | C2 −15 (high), C3 −3 (medium), C4 −10 (Red 40, Yellow 5, Yellow 6, Blue 1), C7 −5 (sucralose) | **67** | none |
| 45 | Gatorade Peanut Butter Chocolate Flavored Protein Bar, Peanut Butter Chocolate | 24 | 9 | 340 | C1 −25 (high), C2 −15 (high), C3 −3 (medium) | **57** | none |
| 46 | THE Best BAR Ever Dark Chocolate Peanut Butter Protein Bar, Dark Chocolate Peanut Butter | 10 | 4 | 200 | C1 −25 (high), C2 −15 (high), C3 −3 (medium), C7 −5 (monk fruit) | **52** | none |
| 47 | Anabar White Chocolate Cinnamon Swirl Crunch Protein-packed Candy Bar, White Chocolate Cinnamon Swirl Crunch | 15 | 4 | 125 | C1 −25 (high), C2 −15 (high), C3 −3 (medium) | **57** | C10 cottonseed oil, soybean oil, canola oil |
| 48 | Perfect BAR Salted Caramel Protein Bar, Salted Caramel | 11 | 3.5 | 130 | per 100 g: 20 formula points, 23 on 0 to 100 | **23** | none |
| 49 | Nugo Chocolate Coconut Protein Bars, Chocolate Coconut | 15 | 4 | 120 | C1 −25 (high), C2 −15 (high), C3 −3 (medium) | **57** | none |
| 50 | Promax Double Fudge Brownie Flavored Protein Bar, Double Fudge Brownie | 28 | 6 | 210 | C1 −25 (high), C2 −15 (high), C3 −3 (medium) | **57** | C11 carrageenan |
| 51 | Meijer Nut & Salted Caramel Protein Chewy Bars, Nut & Salted Caramel | 5 | 2.5 | 75 | C1 −10 (medium), C2 −5 (medium) | **85** | C10 canola oil |
| 52 | Eatpastry Chocolate Chip Protein Cookie Dough, Chocolate Chip | 9 | 7 | 60 | per 100 g: 16 formula points, 32 on 0 to 100 | **32** | none |
| 53 | Power Crunch Key Lime Pie Protein Energy Bars, Key Lime Pie | 6 | 7 | 100 | C1 −10 (medium), C2 −15 (high), C7 −5 (stevia, monk fruit) | **70** | C10 canola oil |
| 54 | Kind Peanut Butter Banana Dark Chocolate Breakfast Protein Bars, Peanut Butter Banana Dark Chocolate | 7 | 2 | 125 | per 100 g: 13 formula points, 42 on 0 to 100 | **42** | C10 canola oil, peanut oil |
| 55 | ONE Vanilla Latte Coffee Shop Protein Bars, Vanilla Latte | 0 | 5 | 220 | C2 −15 (high), C3 −3 (medium), C7 −5 (sucralose) | **77** | none |
| 56 | Jimmy! Caramel, Chocolate, Nut Protein Bar, Caramel, Chocolate, Nut | 3 | 4 | 300 | C1 −10 (medium), C2 −15 (high), C3 −3 (medium) | **72** | C10 peanut oil |
| 57 | Vital Proteins Stay Vital Collagen 8 g, Protein 13 g, Sugar 4 g, Fiber 11 g Bar, Brownie Sea Salt, Brownie Sea Salt | 2 | 4 | 100 | C2 −15 (high), C7 −5 (monk fruit) | **80** | none |
| 58 | Zoneperfect High Protein Bars, Banana Nut Crunch | 4 | 4 | 350 | C1 −10 (medium), C2 −15 (high), C3 −3 (medium), C7 −5 (stevia, monk fruit) | **67** | none |
| 59 | Optimum Nutrition Chocolate Raspberry Creme Protein Wafers, Chocolate Raspberry Creme | 5 | 6 | 95 | C1 −10 (medium), C2 −15 (high), C7 −5 (sucralose) | **70** | C10 sunflower oil |
| 60 | think! S'mores Protein+ 150 Calorie Bar, S'mores | 4 | 2 | 170 | C1 −10 (medium), C2 −5 (medium), C3 −3 (medium) | **82** | C10 sunflower oil |
| 61 | Skinny Jimmy! Chocolate Peanut Butter High Protein Bar, Chocolate Peanut Butter | 2 | 2 | 80 | C2 −5 (medium) | **95** | C10 peanut oil |
| 62 | Annie's Peanut Butter Cookie Dough Protein Bar, Peanut Butter | 9 | 2.5 | 110 | per 100 g: 19 formula points, 24 on 0 to 100 | **24** | none |
| 63 | Bulletproof Peanut Butter Chocolate Chip Protein Crisp Bar, Peanut Butter Chocolate Chip | 0 | 2.5 | 310 | C2 −5 (medium), C3 −3 (medium), C7 −5 (stevia, monk fruit) | **87** | C8 erythritol |
| 64 | FitCrunch Caramel Peanut Whey Protein Baked Bars, Caramel Peanut | 5 | 8 | 490 | C1 −10 (medium), C2 −15 (high), C3 −10 (high), C7 −5 (sucralose) | **60** | C9 16 g, C11 carrageenan |
| 65 | Sinister Labs Peanut Butter Crunch Flavor Double Layer High Protein Crunch Bars, Peanut Butter Crunch | 7 | 8 | 490 | C1 −10 (medium), C2 −15 (high), C3 −10 (high), C7 −5 (sucralose) | **60** | C10 soybean oil, sunflower oil |
| 66 | NOW Pea Protein 25 g Protein Powder, Vanilla Toffee, Vanilla Toffee | 0 | 0 | 540 | C3 −10 (high), C7 −5 (stevia) | **85** | none |
| 67 | Premier Protein Protein 25g Plant-based Powder | 0 | 0 | 510 | C3 −10 (high), C7 −5 (sucralose) | **85** | none |
| 68 | Gatorade Almond Butter Flavored Whey Protein with Almond Butter Protein Bars, Almond Butter | 8 | 1.5 | 120 | C1 −10 (medium), C2 −5 (medium), C3 −3 (medium), C7 −5 (stevia) | **77** | none |
| 69 | Jimmy! Chocolate Peanut Butter Clean Protein Bar, Chocolate Peanut Butter | 4 | 5 | 230 | C1 −10 (medium), C2 −15 (high), C3 −3 (medium) | **72** | none |
| 70 | Alani NU Peanut Butter Brownie Flavored Whey Protein Powder, Peanut Butter Brownie | 0 | 0 | 150 | C3 −3 (medium), C7 −5 (sucralose, acesulfame K) | **92** | C11 carrageenan |
| 71 | Orgain S'mores Protein 10g Snack Bar, S'mores | 6 | 1.5 | 260 | C1 −10 (medium), C2 −5 (medium), C3 −3 (medium) | **82** | C8 erythritol |
| 72 | GNC 100% Whey Protein 24 g Powder, Galactic Cookies & Cream, Galactic Cookies & Cream | 1 | 1.5 | 240 | C2 −5 (medium), C3 −3 (medium), C7 −5 (sucralose, acesulfame K) | **87** | C11 carrageenan |
| 73 | Greenwise Vanilla Whey Protein Powder, Vanilla | 0 | 0 | 30 | C7 −5 (stevia) | **95** | none |
| 74 | Ready Nutrition Vanilla 100% Whey Ready Protein Powder, Vanilla | 0 | 0 | 140 | C3 −3 (medium), C7 −5 (stevia, monk fruit) | **92** | none |
| 75 | Garden OF Life Raw Organic Plant-based Protein 22 g Clean & Complete Powder, Chocolate, Chocolate | 0 | 1 | 360 | C3 −3 (medium), C7 −5 (stevia) | **92** | C8 erythritol |
| 76 | Sprout Living Simple Watermelon Seed Protein, Watermelon | 0 | 0 | 0 | none | **100** | none |
| 77 | Jimmy! Immune Citrus Burst Protein Bar, Immune Citrus Burst | 1 | 1 | 75 | none | **100** | none |
| 78 | Vital Proteins Unsweetened Plant Protein Powder | 0 | 0.5 | 105 | none | **100** | none |
| 79 | Unite Milk Tea Protein Bar Double Tea, Milk Tea | 2 | 1 | 15 | none | **100** | C10 soybean oil |
| 80 | NO COW Key Lime Pie Dipped Protein Bars, Key Lime Pie | 0 | 3.5 | 190 | C2 −5 (medium), C3 −3 (medium), C7 −5 (stevia, monk fruit) | **87** | C8 erythritol |
| 81 | Quest Birthday Cake Protein Bars, Birthday Cake | 0 | 4 | 250 | C2 −15 (high), C3 −3 (medium), C7 −5 (sucralose) | **77** | C8 erythritol |
| 82 | Garden OF Life Organic Plant-based Performance Protein 20 g Bars, Chocolate Mint, Chocolate Mint | 6 | 3 | 110 | C1 −10 (medium), C2 −5 (medium), C7 −5 (stevia) | **80** | C8 erythritol |
| 83 | think! Lemon Delight High Protein Bars, Lemon Delight | 0 | 3.5 | 230 | C2 −5 (medium), C3 −3 (medium) | **92** | C10 sunflower oil, C9 13 g |
| 84 | FitCrunch Milk & Cookies Whey Protein Baked Bars, Milk & Cookies | 5 | 14 | 270 | C1 −10 (medium), C2 −15 (high), C3 −3 (medium), C6 −10 (titanium dioxide), C7 −5 (sucralose) | **57** | C10 sunflower oil, soybean oil, C9 20 g |
| 85 | Thinkthin Cookies and Creme High Protein Bars, Cookies and Creme | 0 | 4 | 180 | C2 −15 (high), C3 −3 (medium) | **82** | C10 sunflower oil, C9 22 g |
| 86 | GNC Marvel, 100% Whey Protein 24g Powder, High-flying S'mores, High-flying S'mores | 2 | 1.5 | 190 | C2 −5 (medium), C3 −3 (medium), C4 −10 (Blue 1), C7 −5 (sucralose, acesulfame K) | **77** | C11 carrageenan |
| 87 | Fiber ONE Caramel Nut Protein Chewy Bars, Caramel Nut | 1 | 3.5 | 130 | per 100 g: 14 formula points, 39 on 0 to 100, C7 −5 (stevia) | **34** | C10 canola oil, C8 erythritol, C11 carrageenan |
| 88 | Finish First Strawberry Milkshake Flavored Protein Powder Drink Mix, Strawberry Milkshake | 1 | 1 | 160 | C3 −3 (medium), C7 −5 (sucralose, acesulfame K) | **92** | C10 sunflower oil, C11 carrageenan |
| 89 | Vega Plant-based Protein 20 g Real Food Smoothie Drink Mix, Chocolate Peanut Butter Blast, Chocolate Peanut Butter Blast | 0 | 2 | 260 | C2 −5 (medium), C3 −3 (medium), C7 −5 (stevia) | **87** | C10 sunflower oil |
| 90 | Naturesplus Chocolate Flavored High Protein Energy Meal, Chocolate | 14 | 0 | 70 | C1 −25 (high) | **75** | none |
| 91 | Orgain Organic Protein Powder, Peanut Butter Cup, Peanut Butter Cup | 0 | 1 | 430 | C3 −3 (medium), C7 −5 (stevia) | **92** | C10 sunflower oil, C8 erythritol |
| 92 | Healthy Skoop Mocha Plant-powered Energy Protein with Caffeine, Mocha | 2 | 0 | 200 | C3 −3 (medium), C7 −5 (stevia) | **92** | none |
| 93 | Optimum Nutrition Vanilla Creme Protein Wafers, Vanilla Creme | 2 | 6 | 105 | C2 −15 (high), C7 −5 (sucralose) | **80** | C10 sunflower oil |
| 94 | Meijer Chocolate Chip Granola Protein-rich Bars, Chocolate Chip Granola | 0 | 3.5 | 210 | C2 −5 (medium), C3 −3 (medium), C7 −5 (sucralose) | **87** | C10 soybean oil |
| 95 | Wella BAR Almond Sour Cherry Almond Butter & Honey Chilled Organic Protein Bar, Almond Sour Cherry; Almond Butter & Honey | 6 | 2.5 | 15 | per 100 g: 13 formula points, 42 on 0 to 100 | **42** | C10 sunflower oil |
| 96 | RXBAR 7g. Protein Bar, Peanut Butter Chocolate | 0 | 1 | 65 | none | **100** | none |
| 97 | Finish First Chocolate Cake Batter Syntha-6 Protein Powder Drink Mix, Chocolate Cake Batter | 1 | 2 | 270 | C2 −5 (medium), C3 −3 (medium), C7 −5 (sucralose, acesulfame K) | **87** | C10 sunflower oil |
| 98 | BSN Chocolate Peanut Butter Flavored Syntha-6 Ultra Premium Protein Matrix Protein Powder Drink Mix, Chocolate Peanut Butter | 1 | 2 | 220 | C2 −5 (medium), C3 −3 (medium), C7 −5 (sucralose, acesulfame K) | **87** | C10 sunflower oil, canola oil |
| 99 | Zego Organic Plant Protein | 0 | 0 | 0 | none | **100** | none |
| 100 | Nutrativa Chocolate Caramel Almond Whey Protein Bar, Caramel Almond Chocolate | 5 | 2 | 50 | C1 −10 (medium), C2 −5 (medium) | **85** | C10 canola oil, C8 erythritol |

## Supplement safety

The supplement golden set pins the five safety checks to 50 real labels from the [NIH Dietary Supplement Label Database](https://dsld.od.nih.gov) (DSLD), which is in the public domain.
Thirty are pre-workouts, five carry an ingredient FDA has acted on (DMAA, DMHA, DMBA or BMPEA), and fifteen are protein powders and other supplements.
Each label's DSLD JSON, trimmed to the fields the app reads, is in `src/core/__fixtures__/supplements/`.

The expected results come from a separate worksheet that reads the raw DSLD JSON and applies the method as `rules/rules.json` states it, without the app's code.
`src/core/__tests__/supplementGolden.test.ts` fails if the app gets any status or line differently, if any result lacks evidence or a source, or if caffeine adds up differently.
It also checks blend detection against DSLD's own rows: every row DSLD marks as a blend with undosed parts must be flagged, with the same count of hidden doses, and no other.

How the worksheet reads a label:

- Testing seal: a printed line naming NSF Certified for Sport, Informed Sport, Informed Choice or BSCG passes; "third-party tested" with no program does not.
- Heavy metals: "Results published" only for brands that publish per-batch results we link to; otherwise "No public results".
- Blend: a blend part with no amount (DSLD's "NP"), or a blend that lists its parts only by name, is a hidden dose; one part under its own total hides nothing.
- Caffeine: caffeine itself counts at its printed amount; a plant source (coffee, tea, guarana and others) with no caffeine amount of its own counts as "no amount".
- Banned stimulants: any listed ingredient, by any of its names, at any dose.

| DSLD | Product | Third-party tested | Heavy metals | Proprietary blend | Caffeine | Banned stimulants | Passed |
|---|---|---|---|---|---|---|---|
| 335107 | Cellucor C4 Original Watermelon | Not passed: No testing program on the label | No public results: No public lab results | Passed: Every dose listed | Passed: 200 mg a scoop | Passed: None on the label | 3 of 5 |
| 335103 | Cellucor C4 Original Bubble Yum Original | Not passed: No testing program on the label | No public results: No public lab results | Passed: Every dose listed | Passed: 200 mg a scoop | Passed: None on the label | 3 of 5 |
| 335104 | Cellucor C4 Original Cherry | Not passed: No testing program on the label | No public results: No public lab results | Passed: Every dose listed | Passed: 200 mg a scoop | Passed: None on the label | 3 of 5 |
| 335116 | Cellucor C4 Ultimate Icy Blue Razz | Not passed: No testing program on the label | No public results: No public lab results | Passed: Every dose listed | Worth a look: 300 mg a scoop | Passed: None on the label | 2 of 5 |
| 335127 | Cellucor C4 Ultimate Strength Watermelon | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 2 doses hidden in 150 mg | Worth a look: 300 mg a scoop | Passed: None on the label | 1 of 5 |
| 295486 | Cellucor C4 Original Orange Burst | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 3 doses hidden in 425 mg | Passed: 150 mg a scoop | Passed: None on the label | 2 of 5 |
| 334784 | GHOST Legend Blue Raspberry | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 6 doses hidden in 3 blends | Worth a look: 300 mg, plus 1 with no amount | Passed: None on the label | 1 of 5 |
| 334787 | GHOST Legend Welch's Grape | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 6 doses hidden in 3 blends | Worth a look: 300 mg, plus 1 with no amount | Passed: None on the label | 1 of 5 |
| 327319 | GHOST Legend Lemon Crush | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 2 doses hidden in 50 mg | Worth a look: 250 mg, plus 1 with no amount | Passed: None on the label | 1 of 5 |
| 229010 | DAS Labs Bucked Up Pre-Workout Blue Raz | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 4 doses hidden in 2 blends | Passed: 200 mg a scoop | Passed: None on the label | 2 of 5 |
| 329410 | Bucked Up Bucked Up Pre-Workout Iced Tea Lemonade | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 4 doses hidden in 2 blends | Passed: 200 mg a scoop | Passed: None on the label | 2 of 5 |
| 328426 | Bucked Up Bucked Up Pre-Workout Gold | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 4 doses hidden in 2 blends | Passed: 200 mg a scoop | Passed: None on the label | 2 of 5 |
| 333988 | DAS Labs Bucked Up Pre-Workout KO Kiwi | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 4 doses hidden in 2 blends | Passed: 200 mg a scoop | Passed: None on the label | 2 of 5 |
| 232851 | Gorilla Mind Gorilla Mode Mango Peach | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Worth a look: 350 mg a scoop | Passed: None on the label | 2 of 5 |
| 301124 | Gorilla Mind Gorilla Mode Gorilla Krush | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: 175 mg a serving | Passed: None on the label | 3 of 5 |
| 298797 | Kaged Pre-Kaged Grape | Passed: Informed Sport, on the label | No public results: No public lab results | Worth a look: 29 doses hidden in 100 mg | Worth a look: 274 mg, plus 2 with no amount | Passed: None on the label | 2 of 5 |
| 323462 | Kaged Pre-Kaged Cherry Bomb | Passed: Informed Sport, on the label | No public results: No public lab results | Worth a look: 29 doses hidden in 100 mg | Worth a look: 274 mg, plus 2 with no amount | Passed: None on the label | 2 of 5 |
| 323463 | Kaged Pre-Kaged Elite Fruit Punch | Passed: Informed Sport, on the label | No public results: No public lab results | Worth a look: 2 doses hidden in 150 mg | Worth a look: 388 mg, plus 1 with no amount | Passed: None on the label | 2 of 5 |
| 277643 | Alani Nu Pre-Workout Mimosa | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: 200 mg a scoop | Passed: None on the label | 3 of 5 |
| 336633 | Alani Nu Pre-Workout+ Rocket Pop | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Worth a look: 300 mg a scoop | Passed: None on the label | 2 of 5 |
| 299229 | Ryse Pre-Workout Baja Burst | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Not passed: 416 mg a scoop | Passed: None on the label | 2 of 5 |
| 264526 | Ryse SunnyD Pre-Workout Tangy Original | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Not passed: 400 mg a scoop | Passed: None on the label | 2 of 5 |
| 269517 | Redcon1 Total War Blue Raspberry | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Worth a look: 350 mg, plus 1 with no amount | Passed: None on the label | 2 of 5 |
| 248748 | Legion Pulse Fruit Punch | Not passed: Says tested, names no program | No public results: No public lab results | Passed: No blends on the label | Worth a look: 350 mg a scoop | Passed: None on the label | 2 of 5 |
| 248750 | Legion Pulse Stim-Free Fruit Punch | Not passed: Says tested, names no program | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 42244 | ON Optimum Nutrition Gold Standard Pre-Workout Blueberry Lemonade | Passed: Informed Choice, on the label | No public results: No public lab results | Worth a look: 2 doses hidden in 25 mg | Passed: 175 mg a scoop | Passed: None on the label | 3 of 5 |
| 313189 | RAW Thuper Thavage Pre-Workout White Cherry | Not passed: Says tested, names no program | No public results: No public lab results | Worth a look: 6 doses hidden in 1,000 mg | Not passed: 400 mg a scoop | Passed: None on the label | 1 of 5 |
| 180041 | Metabolic Nutrition E.S.P. Pre-Workout Blue Raspberry | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 9 doses hidden in one blend | Worth a look: 1 source with no amount | Passed: None on the label | 1 of 5 |
| 307031 | Anabolic Warfare Project Bulk | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 31742 | Rivalus Pulse | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 6 doses hidden in 2,400 mg | Passed: None on the label | Passed: None on the label | 2 of 5 |
| 3416 | USPlabs Jack3d Green Apple | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 6 doses hidden in 4,145 mg | Worth a look: 1 source with no amount | Not passed: DMAA on the label | 0 of 5 |
| 21704 | Kempo Nutrition Tiger Claw DMAA | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 8 doses hidden in 3 blends | Worth a look: 2 sources with no amount | Not passed: 2 on the label | 0 of 5 |
| 210046 | Medfit RX Dycardrol DMHA Pre-Workout Pump'd Grape Flavored | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: 200 mg a serving | Not passed: DMHA on the label | 2 of 5 |
| 204923 | Blackstone Labs Dust X Pineapple Mango | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Worth a look: 350 mg a scoop | Not passed: DMHA on the label | 1 of 5 |
| 266785 | Pharma War Alpha Mood | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 3 doses hidden in 1,188 mg | Worth a look: 1 source with no amount | Not passed: DMBA on the label | 0 of 5 |
| 308417 | Optimum Nutrition Gold Standard 100% Whey Vanilla | Passed: Informed Choice, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 308404 | ON OPtimum Nutrition Gold Standard 100% Whey Cookies & Cream | Passed: Informed Choice, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 302405 | Dymatize ISO100 Hydrolyzed Gourmet Chocolate | Passed: Informed Choice, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 210625 | Dymatize ISO100 Clear Grape | Passed: Informed Choice, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 305677 | The Isopure Company Isopure Zero Carb Mint Chocolate Chip | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 63630 | MuscleTech Performance Series Nitro Tech Strawberry | Not passed: No testing program on the label | No public results: No public lab results | Passed: Every dose listed | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 327328 | GHOST Whey Protein Cinnabon | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 274376 | Legion Whey+ Dutch Chocolate | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 323024 | Momentous Essential Protein Vanilla | Passed: NSF Certified for Sport and Informed Sport, on the label | Results published: Momentous publishes results | Passed: Every dose listed | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 232880 | Klean Athlete Klean Isolate | Passed: NSF Certified for Sport, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 309674 | Cellucor Whey Sport Vanilla | Passed: NSF Certified for Sport, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 320087 | RAW BUM Itholate Protein Birthday Cake | Not passed: No testing program on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 3 of 5 |
| 312227 | Transparent Labs Creatine HMB Strawberry Lemonade | Passed: Informed Choice, on the label | No public results: No public lab results | Passed: No blends on the label | Passed: None on the label | Passed: None on the label | 4 of 5 |
| 295773 | Transparent Labs Bulk Strawberry Kiwi | Not passed: No testing program on the label | No public results: No public lab results | Worth a look: 2 doses hidden in 50 mg | Passed: 200 mg a scoop | Passed: None on the label | 2 of 5 |
| 235619 | Garden of Life Sport Organic Plant-Based Energy + Focus Blackberry Flavor | Passed: NSF Certified for Sport and Informed Choice, on the label | No public results: No public lab results | Worth a look: 7 doses hidden in 2 blends | Worth a look: 1 source with no amount | Passed: None on the label | 2 of 5 |

## Swaps

"Low-scoring" means the bad band every score shares: a Clean score under 50, which the Result calls "Better as a treat."
`src/core/__tests__/swaps.test.ts` fails unless every low-scoring golden food gets at least two better priced swaps, from at least two stores, so one sold-out product or one missed price check cannot leave it with none.
It scores your Clean with no avoid list, on the catalog as shipped, on Dec 7, 2026.
The one exception is the Larabar: it lists no protein source, so there is no protein form for a swap to keep, and it has no Swaps screen.

| Barcode | Product | Clean | Priced picks | Stores | Cheapest pick per gram of protein |
|---|---|---|---|---|---|
| 021908122854 | Larabar Peanut Butter Chocolate Chip Bars | 25 | none | none | no protein source listed, so no Swaps screen |
| 855569210083 | Perfect Bar Almond Butter Protein Bars | 42 | 22 | 4 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 748927055726 | ON Deliciously Whipped Protein Snack | 37 | 14 | 3 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 748927959277 | Optimum Nutrition Chocolate Frosted Donut Protein Cake Bites | 47 | 10 | 2 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 834266909650 | BSN Birthday Cake Remix Flavored Protein Crisp Packed Bars | 47 | 10 | 2 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 048107244569 | GNC Confetti Cake Blondie Protein | 47 | 22 | 4 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 855569110925 | Perfect BAR Salted Caramel Protein Bar | 23 | 22 | 4 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 895430002232 | Eatpastry Chocolate Chip Protein Cookie Dough | 32 | 10 | 2 | No Cow Cookies 'N Cream Protein Bar, Clean 87, $0.12/g |
| 602652204074 | Kind Peanut Butter Banana Dark Chocolate Breakfast Protein Bars | 42 | 10 | 2 | No Cow Cookies 'N Cream Protein Bar, Clean 87, $0.12/g |
| 013562110483 | Annie's Peanut Butter Cookie Dough Protein Bar | 24 | 22 | 4 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 016000411494 | Fiber ONE Caramel Nut Protein Chewy Bars | 34 | 22 | 4 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |
| 0759035902062 | Wella BAR Almond Sour Cherry Almond Butter & Honey Chilled Organic Protein Bar | 42 | 22 | 4 | Pure Protein Chocolate Deluxe Protein Bar, Clean 90, $0.09/g |

No golden pre-workout is in the bad band.
The worst are the three that carry a stimulant FDA has acted on and read as pre-workouts (DSLD 3416, 204923 and 210046); the test fails unless each gets a safer swap.
Two other labels with a banned stimulant, Tiger Claw and Alpha Mood, name fewer than two pre-workout ingredients, so they are not pre-workouts and have no Swaps screen.
