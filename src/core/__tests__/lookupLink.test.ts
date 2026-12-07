import { lookupLinkPath } from '../lookupLink';

describe('lookupLinkPath', () => {
  it('sends a food lookup link to the scanner', () => {
    expect(lookupLinkPath('stack://lookup/0888849000470', 7)).toBe('/scan?code=0888849000470&at=7');
  });

  it('keeps supplement mode', () => {
    expect(lookupLinkPath('stack://lookup/0855894008935?mode=supplement', 7)).toBe('/scan?code=0855894008935&mode=supplement&at=7');
  });

  it('accepts the path form, the dev-client form and a trailing slash', () => {
    expect(lookupLinkPath('/lookup/0888849000470', 7)).toBe('/scan?code=0888849000470&at=7');
    expect(lookupLinkPath('exp+stack://--/lookup/0888849000470', 7)).toBe('/scan?code=0888849000470&at=7');
    expect(lookupLinkPath('stack://lookup/0888849000470/', 7)).toBe('/scan?code=0888849000470&at=7');
  });

  it('stamps each opening so the same link twice is two lookups', () => {
    expect(lookupLinkPath('stack://lookup/0888849000470', 1)).not.toBe(lookupLinkPath('stack://lookup/0888849000470', 2));
  });

  it('ignores other modes and other links', () => {
    expect(lookupLinkPath('stack://lookup/0888849000470?mode=food', 7)).toBe('/scan?code=0888849000470&at=7');
    expect(lookupLinkPath('stack://profile')).toBeNull();
    expect(lookupLinkPath('stack://lookup/not-a-code')).toBeNull();
    expect(lookupLinkPath('stack://lookup/12%2F34')).toBeNull();
  });
});
