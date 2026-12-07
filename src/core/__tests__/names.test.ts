import { SPELLINGS, tidyName, WHOLE_NAME_SPELLINGS } from '../names';

describe('tidyName', () => {
  it('is null for nothing', () => {
    expect(tidyName(undefined)).toBeNull();
    expect(tidyName(null)).toBeNull();
    expect(tidyName('   ')).toBeNull();
  });

  it('title-cases ordinary words', () => {
    expect(tidyName('CHOCOLATE PEANUT BUTTER LEAN BAR')).toBe('Chocolate Peanut Butter Lean Bar');
    expect(tidyName('HIGH PROTEIN MILK SHAKE, CHOCOLATE')).toBe('High Protein Milk Shake, Chocolate');
    expect(tidyName('DRY ROASTED (SALTED) ALMONDS')).toBe('Dry Roasted (Salted) Almonds');
    expect(tidyName('PURE PROTEIN')).toBe('Pure Protein');
    expect(tidyName('CRÈME BRÛLÉE AÇAÍ')).toBe('Crème Brûlée Açaí');
    expect(tidyName('SKINNY JİMMY!')).toBe('Skinny Jimmy!');
    expect(tidyName('CHOCOLATE (DOUBLE RICH)')).toBe('Chocolate (Double Rich)');
  });

  it('keeps a mixed-case name exactly as the source writes it', () => {
    expect(tidyName('think! High Protein Bar')).toBe('think! High Protein Bar');
    expect(tidyName('Bsn')).toBe('Bsn');
    expect(tidyName('  Barebells  ')).toBe('Barebells');
  });

  it('keeps acronyms with no vowel in capitals', () => {
    expect(tidyName('BSN')).toBe('BSN');
    expect(tidyName('GNC')).toBe('GNC');
    expect(tidyName('BBQ PB&J BITES')).toBe('BBQ PB&J Bites');
  });

  it('spells listed brands their own way', () => {
    expect(tidyName('EAS')).toBe('EAS');
    expect(tidyName('RXBAR')).toBe('RXBAR');
    expect(tidyName('IQBAR')).toBe('IQBAR');
    expect(tidyName('MET-RX')).toBe('MET-Rx');
    expect(tidyName('THINK!')).toBe('think!');
    expect(tidyName('GOMACRO')).toBe('GoMacro');
    expect(tidyName('FITCRUNCH')).toBe('FitCrunch');
    expect(tidyName('MUSCLETECH')).toBe('MuscleTech');
    expect(tidyName('ISO 100 HYDROLYZED')).toBe('ISO 100 Hydrolyzed');
    expect(tidyName('WHEY PROTEIN 18 G, BCAAS 3.8 G/SERVING')).toBe('Whey Protein 18 g, BCAAs 3.8 g/Serving');
    expect(tidyName('EAA + BCAA')).toBe('EAA + BCAA');
  });

  it('finds a listed brand inside a name, as whole words only', () => {
    expect(tidyName('GOMACRO, THRIVE, ANCIENT SEEDS SUPERFOOD NUT BAR')).toBe('GoMacro, Thrive, Ancient Seeds Superfood Nut Bar');
    expect(tidyName('EASY MAC')).toBe('Easy Mac');
    expect(tidyName('WHEY ISOLATE')).toBe('Whey Isolate');
  });

  it('spells a brand that is also a word only when it is the whole name', () => {
    expect(tidyName('ON')).toBe('ON');
    expect(tidyName('PROTEIN ON THE GO')).toBe('Protein On The Go');
  });

  it('writes amounts and units the way a label does', () => {
    expect(tidyName('GNC 100% WHEY')).toBe('GNC 100% Whey');
    expect(tidyName('ALMONDS 2.5 OZ')).toBe('Almonds 2.5 oz');
    expect(tidyName('COLD BREW 12 FL OZ')).toBe('Cold Brew 12 fl oz');
    expect(tidyName('KELLOGG APPLE JACKS .9OZ 100CT')).toBe('Kellogg Apple Jacks .9oz 100ct');
    expect(tidyName('RXBAR 7G. PROTEIN BAR')).toBe('RXBAR 7g. Protein Bar');
    expect(tidyName('PROTEIN 22 G MATRIX')).toBe('Protein 22 g Matrix');
    expect(tidyName('2ND HARVEST')).toBe('2nd Harvest');
  });

  it('keeps letters with digits, such as vitamins and product codes', () => {
    expect(tidyName('VITAMIN B12 AND D3')).toBe('Vitamin B12 And D3');
    expect(tidyName('SYNTHA-6 ISOLATE')).toBe('Syntha-6 Isolate');
    expect(tidyName('ISO100 WHEY')).toBe('ISO100 Whey');
    expect(tidyName('TB12 PB2 BITES')).toBe('TB12 PB2 Bites');
    expect(tidyName('REDCON1 BAR LEAN1')).toBe('Redcon1 Bar Lean1');
  });

  it('lowers the letters after an apostrophe and keeps titles in title case', () => {
    expect(tidyName("COOKIES 'N CREAM")).toBe("Cookies 'n Cream");
    expect(tidyName("S'MORES")).toBe("S'mores");
    expect(tidyName('FA!RLIFE')).toBe('Fa!rlife');
    expect(tidyName(":RATIO PROTEIN")).toBe(':ratio Protein');
    expect(tidyName('M&M\'S FRUIT&GRAIN A.M.')).toBe("M&M's Fruit&Grain A.M.");
    expect(tidyName("DR. MCDOUGALL'S")).toBe("Dr. Mcdougall's");
  });

  it('lists each brand spelling once, with no spelling a rule already gives', () => {
    const all = [...SPELLINGS, ...WHOLE_NAME_SPELLINGS];
    expect(new Set(all.map((s) => s.toUpperCase())).size).toBe(all.length);
    for (const s of SPELLINGS) {
      const plain = s.toUpperCase().replace(/[A-Z]+/g, (w) => (/[AEIOUY]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w));
      expect(plain).not.toBe(s);
    }
  });
});

/** Names exactly as USDA FoodData Central's Branded Foods release of 2026-10-29 stores them. */
describe('tidyName on real USDA names', () => {
  it.each([
    ['BSN', 'ULTRA PREMIUM PROTEIN DRINK, VANILLA MILKSHAKE', 'BSN', 'Ultra Premium Protein Drink, Vanilla Milkshake'],
    ['GNC', 'LEAN BAR', 'GNC', 'Lean Bar'],
    ['ON', 'DELICIOUSLY WHIPPED PROTEIN SNACK', 'ON', 'Deliciously Whipped Protein Snack'],
    ['EAS', 'PURE WHEY PROTEIN BARS, ALMOND TOFFEE', 'EAS', 'Pure Whey Protein Bars, Almond Toffee'],
    ['RXBAR', 'PROTEIN BAR, PEANUT BUTTER', 'RXBAR', 'Protein Bar, Peanut Butter'],
    ['IQBAR', 'LEMON BLUEBERRY BAR, LEMON BLUEBERRY', 'IQBAR', 'Lemon Blueberry Bar, Lemon Blueberry'],
    ['MET-RX', 'HIGH PROTEIN MILK SHAKE, CHOCOLATE', 'MET-Rx', 'High Protein Milk Shake, Chocolate'],
    ['THINK!', 'CHOCOLATE PEPPERMINT FLAVORED PROTEIN+150 CALORIE BAR', 'think!', 'Chocolate Peppermint Flavored Protein+150 Calorie Bar'],
    [
      'BSN',
      'SYNTHA-6 ULTRA PREMIUM PROTEIN 22 G MATRIX POWDER DRINK MIX, STRAWBERRY MILKSHAKE',
      'BSN',
      'Syntha-6 Ultra Premium Protein 22 g Matrix Powder Drink Mix, Strawberry Milkshake',
    ],
    ['ON', 'STRAWBERRY CREAM FLAVORED GOLD STANDARD 100% CASEIN PROTEIN POWDER DRINK MIX', 'ON', 'Strawberry Cream Flavored Gold Standard 100% Casein Protein Powder Drink Mix'],
    ['QUEST', "COOKIES & CREAM FLAVOR PROTEIN BAR, COOKIES & CREAM", 'Quest', 'Cookies & Cream Flavor Protein Bar, Cookies & Cream'],
  ])('%s %s', (brand, description, wantBrand, wantName) => {
    expect(tidyName(brand)).toBe(wantBrand);
    expect(tidyName(description)).toBe(wantName);
  });
});
