/** The rules the repository ships (rules/rules.json), checked and typed, for tests. */
import rulesJson from '../../../rules/rules.json';
import { parseRules, type Rules } from '../rules';

function load(): Rules {
  const parsed = parseRules(rulesJson);
  if (!parsed.ok) throw new Error(`rules/rules.json is invalid:\n${parsed.errors.join('\n')}`);
  return parsed.rules;
}

export const RULES: Rules = load();
