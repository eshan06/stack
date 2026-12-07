import type { CandidatesResponse } from '../../../core/candidates';
import type { CandidatesFetch } from '../../../data/api';
import { CACHE_MS, makeCandidateCache } from '../candidateCache';

const answer = (n: number) => ({ total: n }) as unknown as CandidatesResponse;

function setup(results: CandidatesFetch[]) {
  let clock = 0;
  const fetch = jest.fn(async (_path: string) => results.shift()!);
  const cache = makeCandidateCache(fetch, () => clock);
  return { cache, fetch, tick: (ms: number) => (clock += ms) };
}

describe('candidate cache', () => {
  it('asks once per path while the list, See all and a detail screen all want it', async () => {
    const { cache, fetch } = setup([{ kind: 'ok', response: answer(1) }]);
    const [a, b] = await Promise.all([cache.get('/v1/candidates/bar/dairy'), cache.get('/v1/candidates/bar/dairy')]);
    expect(a).toBe(b);
    await cache.get('/v1/candidates/bar/dairy');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('hands over an answer that has arrived without waiting, so the next screen opens ready', async () => {
    const { cache } = setup([{ kind: 'ok', response: answer(2) }]);
    const pending = cache.get('/p');
    expect(cache.arrived('/p')).toBeUndefined();
    await pending;
    expect(cache.arrived('/p')).toEqual(answer(2));
    expect(cache.arrived('/other')).toBeUndefined();
  });

  it('forgets a failed answer, so a retry asks again', async () => {
    const { cache, fetch } = setup([{ kind: 'failed' }, { kind: 'ok', response: answer(3) }]);
    await expect(cache.get('/p')).resolves.toBeNull();
    expect(cache.arrived('/p')).toBeUndefined();
    await expect(cache.get('/p')).resolves.toEqual(answer(3));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('asks again after an hour', async () => {
    const { cache, fetch, tick } = setup([
      { kind: 'ok', response: answer(4) },
      { kind: 'ok', response: answer(5) },
    ]);
    await cache.get('/p');
    tick(CACHE_MS - 1);
    expect(cache.arrived('/p')).toEqual(answer(4));
    tick(1);
    expect(cache.arrived('/p')).toBeUndefined();
    await expect(cache.get('/p')).resolves.toEqual(answer(5));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('clears every answer', async () => {
    const { cache } = setup([{ kind: 'ok', response: answer(6) }]);
    await cache.get('/p');
    cache.clear();
    expect(cache.arrived('/p')).toBeUndefined();
  });
});
