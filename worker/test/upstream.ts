/**
 * A stand-in for the upstream APIs, answering from responses recorded from the real ones
 * (src/core/__fixtures__/upstream). Any call it has no answer for fails the test.
 */
import dsldLabel289172 from '../../src/core/__fixtures__/upstream/dsld-label-289172.json';
import dsldLabel41065 from '../../src/core/__fixtures__/upstream/dsld-label-41065.json';
import dsldSearchOn from '../../src/core/__fixtures__/upstream/dsld-search-748927028669.json';
import dsldEmpty from '../../src/core/__fixtures__/upstream/dsld-search-empty.json';
import offBarebells from '../../src/core/__fixtures__/upstream/off-0850000429093.json';
import offMissing from '../../src/core/__fixtures__/upstream/off-0089999417303.json';
import usdaEmpty from '../../src/core/__fixtures__/upstream/usda-search-empty.json';
import usdaWelchs from '../../src/core/__fixtures__/upstream/usda-search-0034856840688.json';
import usdaPureProtein from '../../src/core/__fixtures__/upstream/usda-search-749826579481.json';
import type { Fetch } from '../src/env';

/**
 * 'network-error' is a failed connection; 'timeout' is the request's own timeout firing, as
 * getJson's AbortSignal.timeout does after 8 seconds (answered at once, so tests do not wait).
 */
export type Answer = { status: number; body: unknown } | 'network-error' | 'timeout';

export const FIXTURES = {
  usdaPureProtein,
  usdaEmpty,
  usdaWelchs,
  dsldSearchOn,
  dsldEmpty,
  dsldLabel289172,
  dsldLabel41065,
  offBarebells,
  offMissing,
};

/** Answers by URL; `routes` are checked in order, by substring. */
export function upstream(routes: [string, Answer][]) {
  const calls: { url: string; headers: Headers }[] = [];
  const fetch: Fetch = async (input, init) => {
    calls.push({ url: input, headers: new Headers(init?.headers) });
    const route = routes.find(([part]) => input.includes(part));
    if (!route) throw new Error(`unexpected upstream call: ${input}`);
    const answer = route[1];
    if (answer === 'network-error') throw new TypeError('fetch failed');
    if (answer === 'timeout') {
      if (!init?.signal) throw new Error(`upstream call without a timeout: ${input}`);
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    }
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

export const USDA = 'api.nal.usda.gov/fdc/v1/foods/search';
export const DSLD_SEARCH = 'api.ods.od.nih.gov/dsld/v9/search-filter';
export const DSLD_LABEL = 'api.ods.od.nih.gov/dsld/v9/label/';
export const OFF = 'world.openfoodfacts.org/api/v2/product/';

export const ok = (body: unknown): Answer => ({ status: 200, body });

/** How USDA's API (api.data.gov) answers past its hourly limit. */
export const OVER_RATE_LIMIT: Answer = {
  status: 429,
  body: { error: { code: 'OVER_RATE_LIMIT', message: 'You have exceeded your rate limit. Try again later.' } },
};

/** The ways an upstream can fail to answer, by name. */
export const FAILURES: [string, Answer][] = [
  ['429 over its rate limit', OVER_RATE_LIMIT],
  ['503 server error', { status: 503, body: 'Service Unavailable' }],
  ['timeout', 'timeout'],
];
