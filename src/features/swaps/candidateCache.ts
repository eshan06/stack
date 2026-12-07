/**
 * The no-price candidates the API sent, one answer per path for an hour, shared by the Swaps
 * list, See all and the detail screens. A screen opened from the list reads an answer that has
 * already arrived on its first frame, so it never flashes a spinner. A failed answer is not
 * kept, so the next screen (or Retry) asks again.
 */
import type { CandidatesResponse } from '../../core/candidates';
import type { CandidatesFetch } from '../../data/api';

export const CACHE_MS = 60 * 60 * 1000;

type Entry = { at: number; answer: Promise<CandidatesResponse | null>; value?: CandidatesResponse };

export type CandidateCache = {
  /** The answer for a path: the one in flight or kept, or a new request. Null when it failed. */
  get: (path: string) => Promise<CandidatesResponse | null>;
  /** The answer for a path when it has already arrived, without waiting. */
  arrived: (path: string) => CandidatesResponse | undefined;
  /** Forgets every answer. */
  clear: () => void;
};

export function makeCandidateCache(fetch: (path: string) => Promise<CandidatesFetch>, now: () => number = Date.now): CandidateCache {
  const entries = new Map<string, Entry>();
  const fresh = (path: string) => {
    const hit = entries.get(path);
    return hit && now() - hit.at < CACHE_MS ? hit : null;
  };
  return {
    get(path) {
      const hit = fresh(path);
      if (hit) return hit.answer;
      const entry: Entry = { at: now(), answer: Promise.resolve(null) };
      entry.answer = fetch(path).then((r) => {
        if (r.kind === 'ok') {
          entry.value = r.response;
          return r.response;
        }
        if (entries.get(path) === entry) entries.delete(path);
        return null;
      });
      entries.set(path, entry);
      return entry.answer;
    },
    arrived: (path) => fresh(path)?.value,
    clear: () => entries.clear(),
  };
}
