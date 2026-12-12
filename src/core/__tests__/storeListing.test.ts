/**
 * The App Store listing in store/metadata/en-US (store/README.md): within App Store Connect's
 * limits, in the app's voice, and free of onboarding's placeholder numbers and of any health or
 * body promise. The screenshots' headlines are checked with it, from store/screenshots/frames.js, the data frame.html renders.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import placeholders from '../placeholders.json';

const STORE = join(__dirname, '../../../store');
const read = (name: string) => readFileSync(join(STORE, 'metadata/en-US', name), 'utf8').replace(/\n$/, '');

const name = read('name.txt');
const subtitle = read('subtitle.txt');
const promo = read('promotional_text.txt');
const keywords = read('keywords.txt');
const description = read('description.txt');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const frames: [string, string, string][] = require(join(STORE, 'screenshots/frames.js'));
const headlines = frames.map(([, head]) => head.replace('<br>', ' '));
const all = [name, subtitle, promo, keywords, description, ...headlines].join('\n');

describe('the App Store listing', () => {
  it("fits App Store Connect's limits", () => {
    expect(name.length).toBeLessThanOrEqual(30);
    expect(subtitle.length).toBeLessThanOrEqual(30);
    expect(promo.length).toBeLessThanOrEqual(170);
    expect(Buffer.byteLength(keywords)).toBeLessThanOrEqual(100);
    expect(description.length).toBeLessThanOrEqual(4000);
  });

  it('never spends keywords on words the name and subtitle already index', () => {
    const indexed = new Set(`${name} ${subtitle}`.toLowerCase().match(/[a-z]+/g));
    expect(keywords.split(',').filter((k) => indexed.has(k))).toEqual([]);
    expect(keywords).not.toMatch(/\s/);
  });

  it('ends with working Terms and Privacy links, the public pages the app\'s words are served on', () => {
    // Oracle: Apple's Schedule 2 and guideline 3.1.2 (a subscription listing links its terms and
    // privacy policy) and 2.1(a) (no placeholder text). The API serves both pages (worker/src/pages.ts).
    expect(description).toMatch(/\nTerms of Use: https:\/\/stack-api\.stack-worker\.workers\.dev\/terms\nPrivacy Policy: https:\/\/stack-api\.stack-worker\.workers\.dev\/privacy$/);
    expect(all).not.toMatch(/link needed/i);
  });

  it('has six screenshot headlines, each two lines', () => {
    expect(headlines).toHaveLength(6);
    for (const [, head] of frames) expect(head.split('<br>')).toHaveLength(2);
  });

  it('writes the name in lowercase, as the app does', () => {
    expect(all).not.toMatch(/\bStack\b/);
  });

  it('makes no health or body promise', () => {
    for (const w of [/\bhealthy\b/, /\bhealthier\b/, /health score/, /improve your health/, /\bboost/, /\bdetox/, /lose weight/, /weight loss/, /fat loss/, /burn fat/, /build muscle/, /\bleaner\b/, /\bcures?\b/, /\bprevents?\b/, /\btoxic/, /\bharmful/, /!/]) {
      expect(all.toLowerCase()).not.toMatch(w);
    }
  });

  it("never repeats onboarding's placeholder claims", () => {
    // What is left in placeholders.json is numbers; the listing never says the plan's typical
    // score, the result's date, or the long-term claim the onboarding once made.
    expect(Object.values(placeholders).every((v) => typeof v !== 'string')).toBe(true);
    expect(all).not.toMatch(/long-term results|\d+ weeks out|typical today/i);
  });
});
