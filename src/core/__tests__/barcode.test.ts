import { expandUpcE, formatBarcode, gs1CheckDigit, hasValidCheckDigit, normalizeBarcode } from '../barcode';

describe('gs1CheckDigit', () => {
  it.each([
    ['03600029145', 2],
    ['400638133393', 1],
    ['9638507', 4],
    ['04210000526', 4],
  ])('%s -> %i', (body, digit) => {
    expect(gs1CheckDigit(body)).toBe(digit);
  });

  it('validates full codes', () => {
    expect(hasValidCheckDigit('036000291452')).toBe(true);
    expect(hasValidCheckDigit('036000291453')).toBe(false);
    expect(hasValidCheckDigit('12a4')).toBe(false);
  });
});

describe('expandUpcE', () => {
  it.each([
    // Last data digit 0-2: manufacturer code ends in it, product code is the middle three.
    ['04252614', '042100005264'],
    ['01234505', '012000003455'],
    // 3: the zeros go after the third data digit.
    ['01234531', '012300000451'],
    // 4: after the fourth data digit.
    ['01234543', '012340000053'],
    // 5-9: the last digit is the product code's last digit.
    ['01234558', '012345000058'],
    ['01234596', '012345000096'],
  ])('%s -> %s', (upcE, upcA) => {
    expect(expandUpcE(upcE)).toBe(upcA);
    expect(hasValidCheckDigit(upcA)).toBe(true);
  });

  it('accepts the 6 and 7 digit forms some scanners report', () => {
    expect(expandUpcE('425261')).toBe('042100005264');
    expect(expandUpcE('0425261')).toBe('042100005264');
  });

  it('rejects a wrong check digit or number system', () => {
    expect(expandUpcE('04252615')).toBeNull();
    expect(expandUpcE('24252614')).toBeNull();
    expect(expandUpcE('12345')).toBeNull();
  });
});

describe('normalizeBarcode', () => {
  it('maps UPC-A, UPC-E and EAN-13 of one product to one code', () => {
    const fromUpcE = normalizeBarcode('04252614', 'upc_e');
    const fromUpcA = normalizeBarcode('042100005264', 'upc_a');
    const fromIphone = normalizeBarcode('0042100005264', 'ean13');
    expect(fromUpcE?.code).toBe('0042100005264');
    expect(fromUpcA?.code).toBe('0042100005264');
    expect(fromIphone?.code).toBe('0042100005264');
    expect(fromUpcE?.format).toBe('UPC-E');
    expect(fromUpcA?.format).toBe('UPC-A');
  });

  it('reads an iPhone UPC-A (EAN-13 with a leading 0) as UPC-A', () => {
    expect(normalizeBarcode('0036000291452', 'ean13')).toEqual({ code: '0036000291452', format: 'UPC-A' });
  });

  it('reads an Android UPC-A (12 digits)', () => {
    expect(normalizeBarcode('036000291452', 'upc_a')).toEqual({ code: '0036000291452', format: 'UPC-A' });
  });

  it('keeps a real EAN-13', () => {
    expect(normalizeBarcode('4006381333931', 'ean13')).toEqual({ code: '4006381333931', format: 'EAN-13' });
  });

  it('keeps EAN-8 as 8 digits', () => {
    expect(normalizeBarcode('96385074', 'ean8')).toEqual({ code: '96385074', format: 'EAN-8' });
    expect(normalizeBarcode('96385074')).toEqual({ code: '96385074', format: 'EAN-8' });
  });

  it('reads an 8-digit code without a hint as UPC-E when it is not a valid EAN-8', () => {
    expect(hasValidCheckDigit('04252614')).toBe(false);
    expect(normalizeBarcode('04252614')?.code).toBe('0042100005264');
  });

  it('drops a leading 0 from a GTIN-14', () => {
    expect(normalizeBarcode('00036000291452')?.code).toBe('0036000291452');
    expect(normalizeBarcode('10036000291459')).toBeNull();
  });

  it('ignores spaces and dashes typed by hand', () => {
    expect(normalizeBarcode('0 36000 29145 2')?.code).toBe('0036000291452');
    expect(normalizeBarcode('036000-291452')?.code).toBe('0036000291452');
  });

  it.each(['', 'abc', '036000291453', '4006381333932', '1234567890', '96385075'])('rejects %p', (raw) => {
    expect(normalizeBarcode(raw)).toBeNull();
  });
});

describe('formatBarcode', () => {
  it('groups UPC-A the way it is printed', () => {
    expect(formatBarcode({ code: '0841234500214', format: 'UPC-A' })).toBe('8 41234 50021 4');
  });

  it('groups EAN-13 and EAN-8', () => {
    expect(formatBarcode({ code: '4006381333931', format: 'EAN-13' })).toBe('4 006381 333931');
    expect(formatBarcode({ code: '96385074', format: 'EAN-8' })).toBe('9638 5074');
  });
});
