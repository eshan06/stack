# How stack scores

Method v1.4 (rules 1.4.0), updated Dec 12, 2026.

<!-- Generated from rules/rules.json by src/core/methodology.ts. Edit those, then run: npm run docs:methodology -->

Two scores, both from the label.
Every product gets the same rules, and every rule has a source.
Scores are never for sale.
The app shows this same page under Profile, How we score.

## Reading a score

| Score | Meaning |
|---|---|
| 80 to 100 | Good. Keep it. |
| 50 to 79 | Fine, now and then. |
| 0 to 49 | Not a pick. |

## Gains: protein value

### Protein per 100 kcal (G2): 50 pts

Quality-corrected protein for every 100 kcal: no points at 5 g or less, rising in a straight line to full points at 18 g or more.

Evidence: **Strong**.
Arithmetic on numbers every label must print.

Sources:

- [FAO: Dietary protein quality evaluation](https://www.fao.org/ag/humannutrition/35978-02317b979a686a57aa4593304ffc17f06.pdf), Report, 2013
- [ISSN position stand: protein and exercise](https://pubmed.ncbi.nlm.nih.gov/28642676/), Jäger et al., 2017

### Protein per serving (G3): 30 pts

Quality-corrected protein in one serving: no points at 10 g or less, rising to full points at 25 g or more.
More than that is not penalized.

Evidence: **Strong**.
Muscle-building responses to a serving rise up to about 20 to 25 g of good protein.

Sources:

- [ISSN position stand: protein and exercise](https://pubmed.ncbi.nlm.nih.gov/28642676/), Jäger et al., 2017
- [Moore et al.: Protein dose response](https://pubmed.ncbi.nlm.nih.gov/19056590/), AJCN, 2009
- [Trommelen et al.: No upper limit to the response](https://pubmed.ncbi.nlm.nih.gov/38118410/), Cell Rep Med, 2023

### Leucine, estimated (G4): 20 pts

Protein grams times the leucine share of the first-listed source: no points at 1.0 g or less, rising to full points at 2.5 g or more.
It is an estimate, because labels rarely print amino acids.

Evidence: **Moderate**.
Leucine shares come from published amino acid profiles of each protein source.

Sources:

- [Gorissen et al.: Amino acids in protein isolates](https://pmc.ncbi.nlm.nih.gov/articles/PMC6245118/), Amino Acids, 2018
- [Burd et al.: Food-first protein for recovery](https://pmc.ncbi.nlm.nih.gov/articles/PMC6445816/), Sports Med, 2019
- [ISSN position stand: protein and exercise](https://pubmed.ncbi.nlm.nih.gov/28642676/), Jäger et al., 2017

## Clean: protein foods

A product with at least 5 g of protein per 100 kcal, where Gains starts to give credit, is a protein food.
It starts at 100 and loses points for sugar, fat and sodium per serving.
The dye, Red No. 3, titanium dioxide and sweetener rules count for every food.

### Added sugars (C1): −25

For protein foods, FDA's proposed package-front cut-offs rate added sugars as low at 2.5 g or less a serving and high at 10 g or more.
If the label has no added-sugar line, total sugars count instead.
The US Dietary Guidelines recommend limiting added sugars.
We deduct 10 for medium and 25 for high.

Evidence: **Strong**.
Consistent advice from FDA and the Dietary Guidelines.

Sources:

- [FDA: Front-of-package labeling proposal](https://www.federalregister.gov/documents/2025/01/16/2025-00778/food-labeling-front-of-package-nutrition-information), Proposed rule, Jan 16, 2025
- [FDA: The "healthy" claim](https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/use-healthy-claim-food-labeling), Updated Jan 16, 2025
- [US Dietary Guidelines 2025-2030](https://www.realfood.gov/documents/DGA.pdf), Jan 6, 2026

### Saturated fat (C2): −15

For protein foods, FDA's proposed package-front cut-offs rate saturated fat as low at 1 g or less a serving and high at 4 g or more.
The American Heart Association advises choosing unsaturated fats in its place.
Palm and coconut oils count only through this number.
We deduct 5 for medium and 15 for high.

Evidence: **Strong**.
Consistent advice from FDA, the American Heart Association and the Dietary Guidelines.

Sources:

- [FDA: Front-of-package labeling proposal](https://www.federalregister.gov/documents/2025/01/16/2025-00778/food-labeling-front-of-package-nutrition-information), Proposed rule, Jan 16, 2025
- [FDA: The "healthy" claim](https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/use-healthy-claim-food-labeling), Updated Jan 16, 2025
- [AHA: Dietary fats and heart disease](https://pubmed.ncbi.nlm.nih.gov/28620111/), Presidential advisory, 2017
- [AHA: Dietary guidance statement](https://pubmed.ncbi.nlm.nih.gov/41914202/), 2026

### Sodium (C3): −10

For protein foods, FDA's proposed package-front cut-offs rate sodium as low at 115 mg or less a serving and high at 460 mg or more.
We deduct 3 for medium and 10 for high.

Evidence: **Strong**.
Part of FDA's proposed package-front nutrition box.

Sources:

- [FDA: Front-of-package labeling proposal](https://www.federalregister.gov/documents/2025/01/16/2025-00778/food-labeling-front-of-package-nutrition-information), Proposed rule, Jan 16, 2025
- [FDA: The "healthy" claim](https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/use-healthy-claim-food-labeling), Updated Jan 16, 2025

### Certified dyes (C4): −10

FDA is working with food makers to phase out these six petroleum-based dyes, and California's OEHHA found they can affect attention in some children.
The US Dietary Guidelines say to limit them.
We deduct 10 once, however many are listed.

Evidence: **Moderate**.
Moderate evidence for sensitive children; strong policy support.

Sources:

- [FDA: Phasing out petroleum-based dyes](https://www.fda.gov/news-events/press-announcements/hhs-fda-phase-out-petroleum-based-synthetic-dyes-nations-food-supply), Announcement, Apr 22, 2025
- [FDA: Tracking industry pledges on dyes](https://www.fda.gov/food/color-additives-information-consumers/tracking-food-industry-pledges-remove-petroleum-based-food-dyes), Updated Oct 16, 2026
- [OEHHA: Food dyes and children's behavior](https://oehha.ca.gov/risk-assessment/press-release/report-links-synthetic-food-dyes-hyperactivity-and-other-neurobehavioral-effects-children), Assessment, 2021
- [US Dietary Guidelines 2025-2030](https://www.realfood.gov/documents/DGA.pdf), Jan 6, 2026

### Red No. 3 (C5): −20

FDA revoked the authorization of Red No. 3 in food; food use ends after Jan 15, 2027.
FDA says the reason, a finding in male rats, does not apply to people.
We rate it as a regulatory fact and deduct 20.

Evidence: **Strong, as a regulatory fact**.
A regulatory fact.
Evidence of harm to people is weak.

Sources:

- [FDA: Revoking Red No. 3 in food](https://www.fda.gov/food/hfp-constituent-updates/fda-revoke-authorization-use-red-no-3-food-and-ingested-drugs), Jan 15, 2025
- [FDA: Color additive status, Red No. 3](https://www.hfpappexternal.fda.gov/scripts/fdcc/index.cfm?set=ColorAdditives&id=FDCRed3), Status listing

### Titanium dioxide (C6): −10

Not permitted as a food additive in the EU since 2022, after EFSA could not rule out harm to DNA.
Still permitted in the US.
We deduct 10.

Evidence: **Moderate, precautionary**.
A precautionary decision by EU regulators.

Sources:

- [EFSA: Titanium dioxide no longer considered safe](https://www.efsa.europa.eu/en/news/titanium-dioxide-e171-no-longer-considered-safe-when-used-food-additive), May 6, 2021
- [EU: Regulation 2022/63](https://eur-lex.europa.eu/eli/reg/2022/63/oj), Jan 14, 2022

### Sweeteners (C7): −5

WHO advises against non-sugar sweeteners for weight control, and the US Dietary Guidelines say to limit them.
We rate the whole class −5, once, however many are listed.
FDA considers each one safe at approved levels.

Evidence: **Moderate, from health policy**.
Moderate support from health policy.
Evidence of harm at normal amounts is weak.

Sources:

- [WHO: non-sugar sweeteners](https://www.who.int/news/item/15-05-2023-who-advises-not-to-use-non-sugar-sweeteners-for-weight-control-in-newly-released-guideline), Guideline, May 15, 2023
- [US Dietary Guidelines 2025-2030](https://www.realfood.gov/documents/DGA.pdf), Jan 6, 2026
- [FDA: sweeteners in food](https://www.fda.gov/food/food-additives-petitions/aspartame-and-other-sweeteners-food), Updated Feb 27, 2025

## Clean: everyday foods

Everything else, from chips to soda, is scored per 100 g, or 100 mL for a drink, so a small serving cannot hide a dense food.

### Everyday foods (E1): 0 to 100

A product with less than 5 g of protein per 100 kcal is an everyday food, not a protein food.
It is scored per 100 g, or per 100 mL for a drink, so a small serving can't hide a dense food.
We use the published Nutri-Score 2023 formula: points for calories, sugars, saturated fat and salt, minus points for fiber, protein, and fruit, vegetables and legumes.
Drinks, and fats, oils, nuts and seeds, use the formula's own versions, and a drink with sweeteners gets its 4 points for them.
Fruit and vegetables count only for a product that is one of them, or 100% juice, since labels rarely print the share.
The points are placed on 0 to 100 so the formula's two best grades land at 80 to 100, its middle grade at 50 to 79 and its two worst under 50.
The dye, Red No. 3, titanium dioxide and sweetener rules then take their points off, as for every food.
If the record lacks its sugars, saturated fat or sodium, we score it on the rest: the missing value counts for no points, and the result says it is not on file and that the real score could be lower.
A fat, oil, nut or seed without its saturated fat gets no energy points either, since the formula counts its energy from that.
If the record has no calories, or none of sugars, saturated fat and sodium, we say there is not enough label data instead of scoring it.
On the result, sugars, saturated fat and salt are called low, medium or high by the UK's front-of-pack cut-offs, and calories by the formula's energy points.
Nutri-Score is a registered trademark of Santé publique France.
We use its published formula only: stack is not affiliated with Santé publique France and does not show the Nutri-Score logo or grades.

Evidence: **Moderate**.
Designed by public health researchers, run by seven European governments and tested in many studies.
Critics say it can rate some processed foods too well.

Sources:

- [Nutri-Score: Questions and answers](https://www.ral.de/app/uploads/2024/12/nutri-score-faq.pdf), Approved by Santé publique France, Mar 17, 2025
- [Santé publique France: Nutri-Score regulation of use](https://www.santepubliquefrance.fr/media/files/02-determinants-de-sante/nutrition-et-activite-physique/nutri-score/reglement-usage-en), Terms of use
- [Open Food Facts: Nutri-Score 2023 code](https://github.com/openfoodfacts/openfoodfacts-server/blob/main/lib/ProductOpener/Nutriscore.pm), Open source
- [UK: Front of pack nutrition labelling guidance](https://www.gov.uk/government/publications/front-of-pack-nutrition-labelling-guidance), Department of Health and Social Care, 2016

## Your avoid list

Off until you pick them.
Each pick takes points off your own Clean score, never the standard one.

### Seed oils (C10): −5

You chose to avoid seed oils, so we take 5 points off your own Clean score.
This is your preference, not a health penalty: mainstream evidence favors these oils over saturated fat.
The standard score does not count them.

Evidence: **Opinion**.
No mainstream body finds harm.
Large studies link these oils to lower heart risk than saturated fat.

Sources:

- [AHA: Dietary fats and heart disease](https://pubmed.ncbi.nlm.nih.gov/28620111/), Presidential advisory, 2017
- [Marklund et al.: Linoleic acid in 30 cohorts](https://pubmed.ncbi.nlm.nih.gov/30971107/), Circulation, 2019
- [Zhang et al.: Plant oils and mortality](https://pubmed.ncbi.nlm.nih.gov/40048719/), JAMA Intern Med, 2025
- [Johnson and Fritsche: Linoleic acid and inflammation](https://pubmed.ncbi.nlm.nih.gov/22889633/), J Acad Nutr Diet, 2012

### Erythritol (C8): −5

Studies have linked high blood erythritol with heart events, and a small trial found it made platelets more reactive.
FDA says these studies did not show it causes harm.
We take 5 points off only if you pick it in your avoid list.

Evidence: **Weak to moderate evidence**.
Associations and small trials; no regulator has found harm at normal intake.

Sources:

- [Witkowski et al.: Erythritol and cardiac events](https://pubmed.ncbi.nlm.nih.gov/36849732/), Nature Medicine, 2023
- [Witkowski et al.: Erythritol and platelets](https://pubmed.ncbi.nlm.nih.gov/39114916/), ATVB, 2024
- [FDA: sweeteners in food](https://www.fda.gov/food/food-additives-petitions/aspartame-and-other-sweeteners-food), Updated Feb 27, 2025

### Sugar alcohols (C9): −5

At 10 g or more a serving, sugar alcohols may cause stomach upset in some people; FDA requires a laxative-effect warning on foods likely to supply 50 g of sorbitol a day.
We take 5 points off only if you pick it in your avoid list.

Evidence: **Strong, for stomach upset**.
Stomach effects rise with the dose.

Sources:

- [FDA: 21 CFR 184.1835, sorbitol](https://www.ecfr.gov/current/title-21/section-184.1835), eCFR
- [EFSA: Erythritol re-evaluation](https://www.efsa.europa.eu/en/efsajournal/pub/8430), 2023
- [FDA: 21 CFR 101.9, sugar alcohol line](https://www.ecfr.gov/current/title-21/section-101.9), eCFR, current to Dec 3, 2026

### Carrageenan (C11): −5

EFSA kept carrageenan as a permitted additive but noted open questions for people with inflammatory bowel conditions, and one small trial looked at relapse in ulcerative colitis.
We take 5 points off only if you pick it in your avoid list.

Evidence: **Weak evidence**.
No regulator has found harm; the evidence is small and uncertain.

Sources:

- [EFSA: Carrageenan re-evaluation](https://www.efsa.europa.eu/en/efsajournal/pub/5238), 2018
- [Bhattacharyya et al.: Carrageenan in ulcerative colitis](https://pubmed.ncbi.nlm.nih.gov/28447072/), Nutr Healthy Aging, 2017

## Gains: adjustments

Bars are scored against bars, where 60 points on one scale shows as 100, and powders against powders, where 100 does.

### Protein quality (G1): × Q

Protein grams count by their source's quality: whey, milk, casein and egg in full; soy and potato at 90 percent; pea and other legumes at 80; rice, hemp, oat, wheat, beef protein isolate, nuts and seeds alone at 50; collagen not at all, wherever it is listed.
Gelatin counts only when it is the first protein source on the label; collagen always counts.
Ultra-filtered milk, the base of shakes such as Slate and Fairlife, counts as milk protein.
With two or more sources, the first two listed are weighted 2 to 1, and a legume or potato with a grain or seed counts at least 80 percent, because each supplies the amino acid the other runs short of.

Evidence: **Moderate**.
Quality scores for each source vary from study to study, so sources are grouped into bands.

Sources:

- [FDA: 21 CFR 101.9, corrected protein](https://www.ecfr.gov/current/title-21/section-101.9), eCFR, current to Dec 3, 2026
- [FAO: Dietary protein quality evaluation](https://www.fao.org/ag/humannutrition/35978-02317b979a686a57aa4593304ffc17f06.pdf), Report, 2013
- [Hoffman and Falvo: Protein, which is best?](https://pmc.ncbi.nlm.nih.gov/articles/PMC3905294/), J Sports Sci Med, 2004
- [Hertzler et al.: Plant proteins](https://pmc.ncbi.nlm.nih.gov/articles/PMC7760812/), Nutrients, 2020
- [Herreman et al.: Plant and animal protein quality](https://pmc.ncbi.nlm.nih.gov/articles/PMC7590266/), Food Sci Nutr, 2020

### Capped at 70 for added amino acids (G5): Max 70

Label protein is measured from nitrogen, so added glycine, taurine, glutamine, arginine, citrulline, beta-alanine or creatine can count toward it.
When any of them is listed, the Gains score stops at 70.

Evidence: **Strong, for the method**.
Strong that the nitrogen method counts them; any one product may still be fine.

Sources:

- [FDA: 21 CFR 101.9, how protein is measured](https://www.ecfr.gov/current/title-21/section-101.9), eCFR, current to Dec 3, 2026
- [Eashoo v. Iovate settlement](https://truthinadvertising.org/wp-content/uploads/2015/11/Eashoo-v-Iovate-Health-final-approval-of-settlement.pdf), C.D. Cal., approved Apr 5, 2016

## Supplement safety checks

Supplements also get five checks, each passed or not on what the label says.
They never change the Clean or Gains score.

### Third-party tested: A named testing program passes

We pass a label that names an independent banned-substance testing program.
USADA says certification “significantly reduces, but does not necessarily eliminate” the risk.
Programs we look for: NSF Certified for Sport, Informed Sport, Informed Choice and BSCG Certified Drug Free.
A seal on the label passes this check.
It's the brand's claim until your batch matches the program's list.

Sources:

- [USADA: reduce your risk](https://www.usada.org/substances/supplement-connect/reduce-risk-testing-positive-experiencing-adverse-health-effects/), Supplement Connect · usada.org
- [Informed Sport: why the batch number matters](https://sport.wetestyoutrust.com/news/whats-your-supplement-why-batch-number-matters), Dec 3, 2026 · wetestyoutrust.com

### Heavy metals: Links to published results only

We only link to results a lab or the brand published for a named batch.
We don't copy their numbers, and we never guess from the kind of product.

Sources:

- [Consumer Reports protein tests](https://www.consumerreports.org/lead/protein-powders-and-shakes-contain-high-levels-of-lead-a4206364640/), Oct 2025 and Jan 2026
- [KOS: certificates of analysis](https://kos.com/pages/quality-and-safety), Look up by batch · kos.com
- [Momentous: heavy metal results](https://www.livemomentous.com/blogs/all/lead-free-protein-powder), Per batch · livemomentous.com

### Proprietary blend: Flags doses a blend hides

Federal rules let a blend show one total instead of each dose (21 CFR 101.36(c)).
That's legal.
We flag it because you can't tell how much of each you get.

Sources:

- [21 CFR 101.36: Supplement Facts](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-C/section-101.36), Blends, paragraph (c) · ecfr.gov

### Caffeine: Under 300 mg passes, 400 mg or more does not

Under 300 mg a serving passes when every source has an amount.
FDA says 400 mg a day isn't generally linked to negative effects in healthy adults.
From 300 to 399 mg in one serving is worth a look: it's most of FDA's 400 mg a day for healthy adults, before any coffee.
We don't pass 400 mg or more in one serving.
That's FDA's figure for a whole day for healthy adults, in one scoop.

Sources:

- [FDA: how much caffeine is too much](https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much), Current as of Aug 28, 2024 · fda.gov
- [FDA: pure and concentrated caffeine](https://www.fda.gov/food/information-select-dietary-supplement-ingredients-and-other-substances/pure-and-highly-concentrated-caffeine), Current as of Mar 6, 2023 · fda.gov

### Banned stimulants: 6 ingredients FDA has acted on

Any ingredient on our list fails this check, at any dose.
The list comes from FDA's statements on ingredients like DMAA and DMHA, and is checked against the Defense Department's prohibited list every month.
The list: DMAA, DMHA, DMBA, BMPEA, Methylsynephrine and Ephedra.

Sources:

- [FDA: DMAA in dietary supplements](https://www.fda.gov/food/information-select-dietary-supplement-ingredients-and-other-substances/dmaa-products-marketed-dietary-supplements), Current as of Feb 22, 2023 · fda.gov
- [FDA: DMHA in dietary supplements](https://www.fda.gov/food/information-select-dietary-supplement-ingredients-and-other-substances/dmha-dietary-supplements), Current as of Mar 6, 2023 · fda.gov
- [FDA: DMBA in dietary supplements](https://www.fda.gov/food/information-select-dietary-supplement-ingredients-and-other-substances/dmba-dietary-supplements), Current as of Feb 22, 2023 · fda.gov
- [FDA: BMPEA in dietary supplements](https://www.fda.gov/food/information-select-dietary-supplement-ingredients-and-other-substances/bmpea-dietary-supplements), Current as of Feb 22, 2023 · fda.gov
- [FDA: methylsynephrine in dietary supplements](https://www.fda.gov/food/information-select-dietary-supplement-ingredients-and-other-substances/methylsynephrine-dietary-supplements), Current as of Feb 22, 2023 · fda.gov
- [FDA: dietary supplement ingredients](https://www.fda.gov/food/dietary-supplements/information-select-dietary-supplement-ingredients-and-other-substances), Ephedrine alkaloids · current as of May 1, 2026
- [DoD: prohibited ingredients](https://www.opss.org/dod-prohibited-dietary-supplement-ingredients), Updated Nov 12, 2026 · opss.org

## Your stack and your weeks

### Stack score

The average Clean score of the products in your stack, each once.
The Gains average takes only the products that have a Gains score.

### This week

The average Clean score of every product you scanned this week, Sunday to Saturday, each counted once.
A product you swapped away from that week counts as the swap, once you say you bought it.
Your stack score is what you keep, so it can differ: a swap moves it when the product you swapped away from was in your stack.

### The chart

One point a week.
A week with fewer than 3 products, and this week so far, is drawn hollow, and the change from last week shows only when both weeks have at least 3.
A week with no scans is a gap, not a zero.
The dashed line is your stack score at the end of each week.

### When the rules change

Every past week is worked out again under the rules and avoid list in use now, so weeks compare fairly.
A tick marks the day this phone first used a change that moved that score.

### Not a health score

These numbers rate labels, not you.
Averages round half up.

## Where the data comes from

- **[USDA FoodData Central](https://fdc.nal.usda.gov)**: Packaged foods, from labels brands send in.
  Public domain.
- **[NIH Dietary Supplement Label Database](https://dsld.od.nih.gov)**: Supplement Facts labels.
  Public domain; no NIH endorsement is implied.
- **[Labels people photograph](https://github.com/eshan06/stack/blob/main/docs/methodology.md#where-the-data-comes-from)**: When no database has a product, the text read from a label photo and checked by the person who took it.
  Kept with the date, and no name.
- **[Open Food Facts](https://world.openfoodfacts.org)**: Used only when neither has the product.
  © Open Food Facts contributors, under the Open Database License.
  Kept as fetched, never merged with the others.

## Changes

- **1.4.0**, Dec 12, 2026: An everyday food whose record lacks its sugars, saturated fat or sodium is scored on the rest instead of not at all: a missing value counts for no points, and the result says it is not on file and that the real score could be lower.
  A record with no calories, or none of those three, still says there is not enough label data.
  A product scored this way is never offered as a swap.
- **1.3.0**, Dec 9, 2026: Clean scores two kinds of food.
  Protein foods, with at least 5 g of protein per 100 kcal, keep the per-serving rules, and use total sugars when a label has no added-sugar line.
  Everyday foods, such as snacks, candy and drinks, are scored per 100 g with the published Nutri-Score 2023 formula, then lose the same additive points.
  A food with no protein gets Gains 0 instead of an error, and a food whose record lacks calories, sugars, saturated fat or sodium says so instead of getting a score.
- **1.2.0**, Dec 7, 2026: Ultra-filtered milk, the base of shakes such as Slate and Fairlife, counts as milk protein.
  A shake whose label lists it now gets a Gains score instead of none.
- **1.1.0**, Dec 6, 2026: Supplement safety checks: testing seal, heavy metals, proprietary blend, caffeine and banned stimulants.
  Checks are a list, not a score: the Clean and Gains scores do not change.
- **1.0.0**, Dec 6, 2026: First published method: the Gains score from milestone 1, now read from these rules, and Clean score v1 with its avoid list.
