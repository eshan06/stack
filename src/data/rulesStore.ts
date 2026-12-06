/**
 * Which scoring rules the app uses. The app ships rules/rules.json for its first launch,
 * then fetches the current rules from the API on every launch and keeps the last good copy
 * on the phone. A copy that fails its checks (parseRules) is never used, so a bad download
 * leaves the app on the rules it had.
 */
import rulesJson from '../../rules/rules.json';
import { isNewerVersion, parseRules, type Rules } from '../core/rules';
import { fetchRules, type Options } from './api';
import { KEYS, readJson, writeJson } from './storage';

export type ActiveRules = { rules: Rules; etag: string | null; from: 'bundled' | 'saved' | 'api' };

function bundled(): Rules {
  const parsed = parseRules(rulesJson);
  if (!parsed.ok) throw new Error(`rules/rules.json is invalid: ${parsed.errors.join('; ')}`);
  return parsed.rules;
}

export const BUNDLED_RULES: Rules = bundled();

type Saved = { etag: string | null; rules: unknown };

/** The saved copy when it is good and not older than the one the app shipped with. */
export async function loadRules(): Promise<ActiveRules> {
  const saved = await readJson<Saved>(KEYS.rules);
  const parsed = saved ? parseRules(saved.rules) : null;
  if (parsed?.ok && !isNewerVersion(BUNDLED_RULES.version, parsed.rules.version)) {
    return { rules: parsed.rules, etag: saved!.etag, from: 'saved' };
  }
  return { rules: BUNDLED_RULES, etag: null, from: 'bundled' };
}

/** Asks the API for newer rules; returns them (and saves them) or null to keep the current ones. */
export async function refreshRules(current: ActiveRules, options: Options = {}): Promise<ActiveRules | null> {
  const result = await fetchRules(current.etag, options);
  if (result.kind !== 'new' || isNewerVersion(BUNDLED_RULES.version, result.rules.version)) return null;
  await writeJson(KEYS.rules, { etag: result.etag, rules: result.rules } satisfies Saved);
  return { rules: result.rules, etag: result.etag, from: 'api' };
}
