import { productName, servingText } from '../copy';

describe('servingText', () => {
  it('lower-cases shouting serving sizes and leaves normal ones alone', () => {
    expect(servingText('1 BAR (60 g)')).toBe('1 bar (60 g)');
    expect(servingText('2 SCOOPS (62 G)')).toBe('2 scoops (62 g)');
    expect(servingText('1 portion (30.4 g)')).toBe('1 portion (30.4 g)');
  });
});

describe('productName', () => {
  it('puts all-caps names in sentence case and leaves mixed case alone', () => {
    expect(productName('CHOCOLATE CHIP ENERGY BAR')).toBe('Chocolate chip energy bar');
    expect(productName('100% Whey Gold Standard')).toBe('100% Whey Gold Standard');
  });
});
