/**
 * Barcode normalization.
 *
 * Every retail barcode the scanner reads (UPC-A, UPC-E, EAN-13, EAN-8) is turned into one
 * canonical GTIN string, so the same product always looks up the same code:
 * - UPC-A (12 digits) becomes EAN-13 by adding a leading 0. iPhone already reports UPC-A
 *   this way, as an EAN-13 that starts with 0; Android reports the 12 digits.
 * - UPC-E (the 8-digit zero-suppressed UPC) is expanded to its UPC-A form, then to EAN-13.
 * - EAN-8 stays 8 digits, which is how Open Food Facts stores it.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

export type BarcodeFormat = 'EAN-13' | 'UPC-A' | 'UPC-E' | 'EAN-8';

/** The symbology hint a scanner reports, in expo-camera's spelling. */
export type ScannerType = 'ean13' | 'upc_a' | 'upc_e' | 'ean8' | (string & {});

export type NormalizedBarcode = {
  /** Canonical code: 13 digits for UPC-A, UPC-E and EAN-13; 8 digits for EAN-8. */
  code: string;
  /** What was printed on the pack. */
  format: BarcodeFormat;
};

const DIGITS = /^\d+$/;

/** GS1 check digit for the given digits (without their check digit). */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = body.charCodeAt(body.length - 1 - i) - 48;
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

export function hasValidCheckDigit(code: string): boolean {
  if (!DIGITS.test(code) || code.length < 2) return false;
  return gs1CheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/**
 * Expands a UPC-E code to its 12-digit UPC-A form.
 * Accepts 8 digits (number system, 6 data digits, check), 7 digits (no check) or 6 digits
 * (data only, number system 0). Returns null when it is not a valid UPC-E.
 */
export function expandUpcE(raw: string): string | null {
  if (!DIGITS.test(raw)) return null;
  let numberSystem: string;
  let data: string;
  let check: string | null;
  if (raw.length === 8) {
    [numberSystem, data, check] = [raw[0], raw.slice(1, 7), raw[7]];
  } else if (raw.length === 7) {
    [numberSystem, data, check] = [raw[0], raw.slice(1, 7), null];
  } else if (raw.length === 6) {
    [numberSystem, data, check] = ['0', raw, null];
  } else {
    return null;
  }
  if (numberSystem !== '0' && numberSystem !== '1') return null;

  const [d1, d2, d3, d4, d5, d6] = data;
  let body: string;
  switch (d6) {
    case '0':
    case '1':
    case '2':
      body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
      break;
    case '3':
      body = `${d1}${d2}${d3}00000${d4}${d5}`;
      break;
    case '4':
      body = `${d1}${d2}${d3}${d4}00000${d5}`;
      break;
    default:
      body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  }
  const upcABody = numberSystem + body;
  const expected = String(gs1CheckDigit(upcABody));
  if (check !== null && check !== expected) return null;
  return upcABody + expected;
}

/**
 * Normalizes a scanned or typed barcode. Returns null for anything that is not a valid
 * UPC-A, UPC-E, EAN-13 or EAN-8 code (wrong length, letters or a bad check digit).
 *
 * The scanner type is a hint: it settles the one ambiguous case, an 8-digit code that could
 * be either UPC-E or EAN-8. Without a hint, a valid EAN-8 wins, then UPC-E.
 */
export function normalizeBarcode(raw: string, type?: ScannerType): NormalizedBarcode | null {
  const data = raw.replace(/[\s-]/g, '');
  if (!DIGITS.test(data)) return null;

  if (type === 'upc_e' || data.length === 6 || data.length === 7) {
    const upcA = expandUpcE(data);
    return upcA ? { code: `0${upcA}`, format: 'UPC-E' } : null;
  }

  switch (data.length) {
    case 8: {
      if (hasValidCheckDigit(data)) return { code: data, format: 'EAN-8' };
      if (type === 'ean8') return null;
      const upcA = expandUpcE(data);
      return upcA ? { code: `0${upcA}`, format: 'UPC-E' } : null;
    }
    case 12:
      return hasValidCheckDigit(data) ? { code: `0${data}`, format: 'UPC-A' } : null;
    case 13:
      if (!hasValidCheckDigit(data)) return null;
      return { code: data, format: data[0] === '0' ? 'UPC-A' : 'EAN-13' };
    case 14:
      // A GTIN-14 with a leading 0 is the same item as its EAN-13.
      return data[0] === '0' ? normalizeBarcode(data.slice(1)) : null;
    default:
      return null;
  }
}

/** Groups the canonical code the way it is printed under the bars. */
export function formatBarcode({ code, format }: NormalizedBarcode): string {
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
  if (format === 'EAN-13') return `${code[0]} ${code.slice(1, 7)} ${code.slice(7)}`;
  const upcA = code.slice(1);
  return `${upcA[0]} ${upcA.slice(1, 6)} ${upcA.slice(6, 11)} ${upcA[11]}`;
}
