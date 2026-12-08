import { pendingSeed, seedLinkPath } from '../seedLink';

const known = (name: string) => ['3-weeks', '20-weeks', 'swap-day'].includes(name);

describe('seedLinkPath', () => {
  it('sends a seed link to Home with the seed as a parameter, so no screen opens for it', () => {
    expect(seedLinkPath('stack://seed/3-weeks', 7)).toBe('/?seed=3-weeks&at=7');
  });

  it('accepts the path form, the dev-client form and a trailing slash', () => {
    expect(seedLinkPath('/seed/3-weeks', 7)).toBe('/?seed=3-weeks&at=7');
    expect(seedLinkPath('exp+stack://--/seed/3-weeks', 7)).toBe('/?seed=3-weeks&at=7');
    expect(seedLinkPath('stack://seed/3-weeks/', 7)).toBe('/?seed=3-weeks&at=7');
  });

  it('stamps each opening so the same link twice seeds twice', () => {
    expect(seedLinkPath('stack://seed/3-weeks', 1)).not.toBe(seedLinkPath('stack://seed/3-weeks', 2));
  });

  it('leaves other links alone', () => {
    expect(seedLinkPath('stack://lookup/0888849000470')).toBeNull();
    expect(seedLinkPath('stack://seed/')).toBeNull();
    expect(seedLinkPath('stack://seed/../profile')).toBeNull();
    expect(seedLinkPath('stack://profile')).toBeNull();
  });
});

describe('pendingSeed', () => {
  it('asks for a known seed once per opening', () => {
    expect(pendingSeed({ seed: '3-weeks', at: '7' }, null, known)).toEqual({ name: '3-weeks', key: '3-weeks@7' });
    expect(pendingSeed({ seed: '3-weeks', at: '7' }, '3-weeks@7', known)).toBeNull();
    expect(pendingSeed({ seed: '3-weeks', at: '8' }, '3-weeks@7', known)).toEqual({ name: '3-weeks', key: '3-weeks@8' });
  });

  it('ignores Home without a seed and unknown names', () => {
    expect(pendingSeed({}, null, known)).toBeNull();
    expect(pendingSeed({ seed: 'nope', at: '7' }, null, known)).toBeNull();
  });
});
