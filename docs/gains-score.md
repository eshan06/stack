# The Gains score

The Gains score rates how useful a product's protein is for building muscle, from 0 to 100.
Every input is printed on the label: protein, calories and the ingredient list.
The code is `src/core/gains.ts` and `src/core/proteinSources.ts`, which are pure TypeScript with no React Native imports.
This page is the method as the app applies it, with its sources and a golden file of 30 real products whose scores were worked out by hand.

## How a score is made

### 1. Quality factor Q

Not all protein grams are equal: some sources lack amino acids the body needs, and collagen lacks one entirely.
FDA already handles this for the protein %DV with "corrected protein": protein grams times the protein's PDCAAS (21 CFR 101.9(c)(7)(ii)).
PDCAAS, the protein digestibility-corrected amino acid score, rates a protein from 0 to 1 by its digestibility and its scarcest essential amino acid.
The Gains score borrows that idea, but groups sources into bands so that small differences between studies do not move scores:

| Band | Q | Sources |
|---|---|---|
| A | 1.0 | Whey, milk protein, casein, egg |
| B | 0.9 | Soy, potato |
| C | 0.8 | Pea, chickpea, fava, lentil and mung bean |
| D | 0.5 | Rice, hemp, oat, wheat, nut or seed protein alone |
| E | 0 | Collagen, gelatin |

The app finds protein sources in the ingredient list, in label order.
- One source: Q is that source's band.
- Two or more: the first two listed, weighted 2:1, because ingredients are listed by weight.
- A legume with a grain or seed (pea with rice, for example) fill each other's missing amino acids, so that blend gets at least 0.8.
- No protein source found: Q is 0.8, and the Result screen says the source was not listed.

Corrected protein Pc is protein grams times Q.

### 2. Raw score, the same scale for every product

| Part | Points | Zero at | Full at |
|---|---|---|---|
| Corrected protein density: 100 x Pc / kcal | 50 | 5 g per 100 kcal | 18 g per 100 kcal |
| Corrected protein per serving: Pc | 30 | 10 g | 25 g |
| Estimated leucine: protein g x leucine share of the first-listed source | 20 | 1.0 g | 2.5 g |

Points rise in a straight line between the two ends and stay flat outside them.
Leucine shares, as grams of leucine per gram of protein: whey 10.8%, milk protein 8.7%, casein 7.9%, rice 7.3%, pea 7.1%, egg 6.9%, soy 6.8%, collagen 2.5%, and 7% for any other source.

### 3. Shown score, scaled within the category

Bars always carry fat and carbohydrate, so on one scale nearly every bar would look bad next to a powder.
The shown score compares like with like: the raw score is stretched so a category's cut-offs map to 0 and 100.

| Category | Raw score shown as 0 | Raw score shown as 100 |
|---|---|---|
| Bar | 0 | 60 |
| Powder | 0 | 100 |
| Anything else | 0 | 100 |

The cut-offs were tuned against the golden file below.
The best real bars reach a raw score in the low 50s, so a bar shows 100 at raw 60, which leaves room above today's best.
The best powders reach 100 on the raw scale itself, so powders are not stretched.
Both start at 0, so a shown 0 means no useful protein (collagen, or almost no protein), not merely a weak product.
A first draft started bars at raw 5 and powders at raw 10; on the golden file that showed seven real products as exactly 0, including a 12 g egg-white bar and a hemp powder, so it was dropped.
The Result screen says which comparison it used ("Scored against other bars").
A product is a bar or a powder by its Open Food Facts categories first, then by its name and serving size.

### 4. Cap at 70 for added amino acids or creatine

Protein on a label is measured from nitrogen, so free amino acids and creatine count as "protein" even though they do not build muscle like whole protein.
When glycine, taurine, glutamine, arginine, citrulline, beta-alanine or creatine appear in the ingredients, the shown score is capped at 70, and the Result screen says why.

### 5. When there is no score

The app shows no score when protein or calories are missing, or when the calories are too few to hold the protein (under 2.5 kcal per gram of protein), which means the record has an error.

### Not in milestone 1

- The method allows a label's protein %DV to set Q directly. Open Food Facts rarely records %DV, so the app always uses the bands.
- The method lifts the cap for brands that publish an amino acid profile or hold a label-claim certification. Open Food Facts does not record either, so the cap always applies.

## Worked examples: the test-link products

The Maestro test opens these two products through a test link and checks their scores.
Their numbers come from Open Food Facts.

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

## The golden file

The golden file pins the method to 30 real products: 15 bars and 15 powders sold in the US.
Each one's barcode, serving size, protein, calories and ingredient list come from [USDA FoodData Central](https://fdc.nal.usda.gov) Branded Foods, which is in the public domain.
The powders come from the FoodData Central search API and the bars from its October 2026 Branded Foods download; the FDC ID of each record is in the fixture.
FoodData Central gives nutrients per 100 g, so per-serving numbers are per 100 g times the serving size, then rounded the way a US label rounds them: protein to the gram, calories to the nearest 10.

The products were chosen to cover every rule: whey, milk, casein and egg bars; soy, pea and rice products; a complementary pea and rice blend; collagen-led products; a bar with no protein ingredient at all; and products with free amino acids that hit the 70 cap.
A protein source is a protein ingredient: an isolate, concentrate, protein powder, egg white or dry milk.
Whole nuts, seeds, grains and dates are not counted, even when they add a few grams.

Every expected value was worked out independently of the app's code.
The protein sources were read off each ingredient list by a person, not by the app's patterns, and the arithmetic was redone from the method text above in a separate worksheet.
Three rows were also recomputed by hand, step by step: Quest Birthday Cake (89), Built Coconut Puff (0, collagen-led) and MET-Rx Protein Plus (70, capped from 100).
`src/core/__tests__/golden.test.ts` checks that the app finds the same main protein source, quality factor, raw score, cap and shown score for every row; the inputs are in `src/core/__fixtures__/golden.json`.

Columns: Q is the quality factor, Pc the corrected protein, and the three points columns are the parts of the raw score.

| # | Product | Barcode | Protein g | kcal | Sources (hand) | Q | Pc g | Pc/100 kcal | Density pts | Serving pts | Leucine g | Leucine pts | Raw | Scaled | Cap | Score |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Quest Birthday Cake Protein Bar, Birthday Cake (bar) | 888849005956 | 20 | 180 | milk + whey | 1.000 | 20.00 | 11.11 | 23.50 | 20.00 | 1.74 | 9.87 | 53.4 | 89 | - | **89** |
| 2 | One Almond Bliss Flavored Protein Bar, Almond Bliss (bar) | 788434107952 | 20 | 240 | milk + whey | 1.000 | 20.00 | 8.33 | 12.82 | 20.00 | 1.74 | 9.87 | 42.7 | 71 | - | **71** |
| 3 | Pure Protein Bars, Chocolate Peanut Caramel (bar) | 749826348414 | 20 | 190 | milk + whey | 1.000 | 20.00 | 10.53 | 21.26 | 20.00 | 1.74 | 9.87 | 51.1 | 85 | - | **85** |
| 4 | Barebells Caramel-Cashew Protein Bar, Caramel-Cashew (bar) | 850000429093 | 20 | 200 | casein + whey | 1.000 | 20.00 | 10.00 | 19.23 | 20.00 | 1.58 | 7.73 | 47.0 | 78 | - | **78** |
| 5 | Built Coconut Puff Protein Bars, Coconut Puff (bar) | 840229302093 | 17 | 140 | collagen + whey | 0.333 | 5.67 | 4.05 | 0.00 | 0.00 | 0.43 | 0.00 | 0.0 | 0 | - | **0** |
| 6 | Rxbar 12 G. Protein Bar, Apple Cinnamon (bar) | 857777004171 | 12 | 210 | egg | 1.000 | 12.00 | 5.71 | 2.75 | 4.00 | 0.83 | 0.00 | 6.7 | 11 | - | **11** |
| 7 | Kind Almond Butter Dark Chocolate Protein Bars, Almond Butter Dark Chocolate (bar) | 602652276927 | 12 | 230 | soy + milk | 0.933 | 11.20 | 4.87 | 0.00 | 2.40 | 0.82 | 0.00 | 2.4 | 4 | - | **4** |
| 8 | No Cow Blueberry Cobbler Flavored Protein Bar, Blueberry Cobbler (bar) | 852346005023 | 22 | 190 | rice + pea | 0.800 | 17.60 | 9.26 | 16.40 | 15.20 | 1.61 | 8.08 | 39.7 | 66 | - | **66** |
| 9 | Aloha Chocolate Chip Cookie Dough Organic Protein Bars, Chocolate Chip Cookie Dough (bar) | 842096106118 | 14 | 240 | rice + seed | 0.500 | 7.00 | 2.92 | 0.00 | 0.00 | 1.02 | 0.29 | 0.3 | 0 | - | **0** |
| 10 | Think! Brownie Crunch High Protein Bars, Brownie Crunch (bar) | 753656709529 | 20 | 230 | soy + casein | 0.933 | 18.67 | 8.12 | 11.98 | 17.33 | 1.36 | 4.80 | 34.1 | 57 | - | **57** |
| 11 | Atkins Chocolate Peanut Butter Flavored Protein Meal Bars, Chocolate Peanut Butter (bar) | 637480025027 | 16 | 240 | soy + collagen | 0.600 | 9.60 | 4.00 | 0.00 | 0.00 | 1.09 | 1.17 | 1.2 | 2 | - | **2** |
| 12 | Gatorade Cookies And Creme Protein Bars, Cookies And Creme (bar) | 052000053654 | 20 | 350 | whey + milk | 1.000 | 20.00 | 5.71 | 2.75 | 20.00 | 2.16 | 15.47 | 38.2 | 64 | - | **64** |
| 13 | Larabar Peanut Butter Chocolate Chip Bars, Peanut Butter Chocolate Chip (bar) | 021908122854 | 5 | 220 | none listed | 0.800 | 4.00 | 1.82 | 0.00 | 0.00 | 0.35 | 0.00 | 0.0 | 0 | - | **0** |
| 14 | Perfect Bar Almond Butter Protein Bars, Almond Butter (bar) | 855569210083 | 13 | 320 | milk + egg | 1.000 | 13.00 | 4.06 | 0.00 | 6.00 | 1.13 | 1.75 | 7.7 | 13 | - | **13** |
| 15 | Met-Rx Protein Plus Protein Bar, Chocolate Chocolate Chunk (bar) | 786560581974 | 32 | 310 | whey + casein | 1.000 | 32.00 | 10.32 | 20.47 | 30.00 | 3.46 | 20.00 | 70.5 | 100 | l-glutamine | **70** |
| 16 | Now Whey Protein Isolate 25 G Protein Powder, Unflavored, Unflavored (powder) | 733739021748 | 25 | 110 | whey | 1.000 | 25.00 | 22.73 | 50.00 | 30.00 | 2.70 | 20.00 | 100.0 | 100 | - | **100** |
| 17 | Isopure Zero Carb Protein Powder, Unflavored, Unflavored (powder) | 089094022990 | 25 | 100 | whey | 1.000 | 25.00 | 25.00 | 50.00 | 30.00 | 2.70 | 20.00 | 100.0 | 100 | - | **100** |
| 18 | Pure Protein Protein Powder (powder) | 749826579481 | 25 | 160 | whey | 1.000 | 25.00 | 15.62 | 40.87 | 30.00 | 2.70 | 20.00 | 90.9 | 91 | - | **91** |
| 19 | Quest Protein Powder, Chocolate Milkshake (powder) | 888849002566 | 23 | 110 | whey + casein + milk | 1.000 | 23.00 | 20.91 | 50.00 | 26.00 | 2.48 | 19.79 | 95.8 | 96 | - | **96** |
| 20 | Muscle Milk Protein Powder, Chocolate (powder) | 660726593202 | 20 | 160 | casein + milk | 1.000 | 20.00 | 12.50 | 28.85 | 20.00 | 1.58 | 7.73 | 56.6 | 57 | - | **57** |
| 21 | Now Pea Protein 24 G Protein Powder, Pure Unflavored, Pure Unflavored (powder) | 733739021328 | 24 | 120 | pea | 0.800 | 19.20 | 16.00 | 42.31 | 18.40 | 1.70 | 9.39 | 70.1 | 70 | - | **70** |
| 22 | Growing Naturals Brown Rice Protein Powder, Chocolate (powder) | 815211010003 | 24 | 120 | rice | 0.500 | 12.00 | 10.00 | 19.23 | 4.00 | 1.75 | 10.03 | 33.3 | 33 | - | **33** |
| 23 | Now Organic Hemp Protein Powder (powder) | 733739059611 | 15 | 120 | hemp | 0.500 | 7.50 | 6.25 | 4.81 | 0.00 | 1.05 | 0.67 | 5.5 | 5 | - | **5** |
| 24 | Bob'S Red Mill Gluten Free Soy Protein Powder (powder) | 039978002525 | 16 | 70 | soy | 0.900 | 14.40 | 20.57 | 50.00 | 8.80 | 1.09 | 1.17 | 60.0 | 60 | - | **60** |
| 25 | Orgain Plant Based Protein Powder, Chocolate (powder) | 851770003872 | 20 | 150 | pea + rice | 0.800 | 16.00 | 10.67 | 21.79 | 12.00 | 1.42 | 5.60 | 39.4 | 39 | - | **39** |
| 26 | Met-Rx Meal Replacement Protein Powder, Extreme Chocolate (powder) | 786560187060 | 36 | 250 | milk + casein + whey + egg | 1.000 | 36.00 | 14.40 | 36.15 | 30.00 | 3.13 | 20.00 | 86.2 | 86 | l-glutamine | **70** |
| 27 | Gatorade Chocolate Flavored Whey Protein Powder, Chocolate (powder) | 052000069617 | 20 | 270 | whey + milk | 1.000 | 20.00 | 7.41 | 9.26 | 20.00 | 2.16 | 15.47 | 44.7 | 45 | - | **45** |
| 28 | Bob'S Red Mill Almond Protein Powder, Almond (powder) | 039978006554 | 20 | 180 | nut | 0.500 | 10.00 | 5.56 | 2.14 | 0.00 | 1.40 | 5.33 | 7.5 | 7 | - | **7** |
| 29 | Muscle Milk High Protein Gainer Powder Drink Mix (powder) | 660726500422 | 16 | 320 | milk + casein + whey | 1.000 | 16.00 | 5.00 | 0.00 | 12.00 | 1.39 | 5.23 | 17.2 | 17 | l-glutamine, taurine | **17** |
| 30 | Humann Protein Powder Drink Mix, Chocolate (powder) | 813188020445 | 20 | 130 | casein + whey | 1.000 | 20.00 | 15.38 | 39.94 | 20.00 | 1.58 | 7.73 | 67.7 | 68 | - | **68** |

## Sources

- USDA FoodData Central, Branded Foods (public domain): https://fdc.nal.usda.gov/download-datasets
- FDA, 21 CFR 101.9(c)(7)(ii), protein %DV from corrected protein: https://www.ecfr.gov/current/title-21/section-101.9
- FAO 2013, Dietary protein quality evaluation in human nutrition: https://www.fao.org/ag/humannutrition/35978-02317b979a686a57aa4593304ffc17f06.pdf
- Hoffman and Falvo 2004, Protein: which is best?, J Sports Sci Med, Table 1 (PDCAAS by source): https://pmc.ncbi.nlm.nih.gov/articles/PMC3905294/
- Hertzler et al. 2020, Plant proteins: assessing their nutritional quality and effects on health and physical function, Nutrients: https://pmc.ncbi.nlm.nih.gov/articles/PMC7760812/
- Herreman et al. 2020, Comprehensive overview of the quality of plant- and animal-sourced proteins, Food Sci Nutr: https://pmc.ncbi.nlm.nih.gov/articles/PMC7590266/
- Burd et al. 2019, Food-first approach to enhance the regulation of post-exercise skeletal muscle protein synthesis, Sports Med: https://pmc.ncbi.nlm.nih.gov/articles/PMC6445816/
- Gorissen et al. 2018, Protein content and amino acid composition of commercially available plant-based protein isolates, Amino Acids, Table 2 (leucine shares): https://pmc.ncbi.nlm.nih.gov/articles/PMC6245118/
- Jäger et al. 2017, International Society of Sports Nutrition position stand: protein and exercise: https://pubmed.ncbi.nlm.nih.gov/28642676/
- Moore et al. 2009, Ingested protein dose response of muscle and albumin protein synthesis after resistance exercise, AJCN: https://pubmed.ncbi.nlm.nih.gov/19056590/
- Trommelen et al. 2023, The anabolic response to protein ingestion during recovery from exercise has no upper limit, Cell Rep Med: https://pubmed.ncbi.nlm.nih.gov/38118410/
- Protein spiking settlements, which show why free amino acids are capped: Eashoo v. Iovate (C.D. Cal. 15-cv-01726), https://truthinadvertising.org/wp-content/uploads/2015/11/Eashoo-v-Iovate-Health-final-approval-of-settlement.pdf
