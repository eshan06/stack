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
export const RULES_ETAG = `"rules-${RULES.version}"`;
