/**
 * The scoring rules this API serves: rules/rules.json from the repository, checked when the
 * Worker starts. Changing a weight is an edit to that file and a deploy of this Worker; the
 * app picks it up on its next launch, with no app release.
 */
import rulesJson from '../../rules/rules.json';
import { parseRules, type Rules } from '../../src/core/rules';

function load(): Rules {
  const parsed = parseRules(rulesJson);
  if (!parsed.ok) throw new Error(`rules/rules.json is invalid: ${parsed.errors.join('; ')}`);
  return parsed.rules;
}

export const RULES: Rules = load();

/** The rules document as served, and its ETag. */
export const RULES_BODY = JSON.stringify(RULES);
/** A short content hash for ETags (FNV-1a, 32 bits). */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

/** Derived from the body, so any change to the rules reaches apps, with or without a version bump. */
export const rulesEtag = (body: string): string => `"rules-${fnv1a(body)}-${body.length}"`;
export const RULES_ETAG = rulesEtag(RULES_BODY);
