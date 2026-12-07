/**
 * Sorting label text into fields. The phone reads the text itself; only that text comes here,
 * and a language model sorts it into a LabelDraft with a fixed JSON Schema. The model sits
 * behind this small interface so it can be swapped, and so tests use recorded answers: CI
 * never calls a live model.
 */
import { DRAFT_JSON_SCHEMA, DRAFT_LIMITS, parseDraft, type LabelDraft } from '../../src/core/labelDraft';
import type { Fetch } from './env';

export type ReaderUsage = { inputTokens: number; outputTokens: number };

export type ReadOutcome =
  | { kind: 'read'; draft: LabelDraft; usage: ReaderUsage }
  /** The model answered, but the text is not a label it can read. */
  | { kind: 'unreadable'; usage: ReaderUsage }
  | { kind: 'error'; reason: string };

export interface LabelReader {
  read(text: { panel: string; ingredients: string }): Promise<ReadOutcome>;
}

export const READER_INSTRUCTIONS = `You turn text read from two photos of a dietary supplement or food label into JSON.
The first text is the Supplement Facts or Nutrition Facts panel; the second is the ingredient list.
Copy what is printed; never guess, add, or correct an ingredient or amount.
- rows: every line of the facts panel in order, with its amount per serving and unit as printed (mg, g, mcg, IU, kcal). Use null for an amount the label does not give.
- A proprietary blend, matrix or complex is one row with blend true, its total as the amount (or null), and its listed parts as members, one ingredient each, with an amount or null.
- Skip footnotes and lines that name no ingredient, such as "Percent Daily Values are based on a 2,000 calorie diet" or "Daily Value not established".
- servingLabel: the serving size as printed, such as "1 scoop (32 g)"; servingG: its weight in grams, or null.
- otherIngredients: the "Other ingredients" or "Ingredients" list as printed, or null.
- statements: printed lines about testing, certification, seals, or warnings, word for word.
- unsure: each field you could not read with confidence, as "rows.<index>.amount" or a field name, with a short note to the person such as "Hard to read. 25 or 23?".
If the text is not a facts panel at all, return every field null or empty and add {"field": "label", "note": "Not a facts panel"} to unsure.`;

/** True when the model said the text is not a label. */
function isNotALabel(draft: LabelDraft): boolean {
  return draft.rows.length === 0 && draft.unsure.some((u) => u.field === 'label');
}

/**
 * How long a read may take. Most take 2 to 5 seconds; now and then one hangs for minutes, and
 * the person should hear that it failed rather than wait. The app waits a little longer.
 */
export const READ_TIMEOUT_MS = 30_000;

/** OpenAI's Responses API with a strict JSON Schema. Model and key come from the Worker's config. */
export function openAiReader(opts: { apiKey: string; model: string; fetch: Fetch; timeoutMs?: number }): LabelReader {
  return {
    async read({ panel, ingredients }) {
      let res: Response;
      try {
        res = await opts.fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { authorization: `Bearer ${opts.apiKey}`, 'content-type': 'application/json' },
          signal: AbortSignal.timeout(opts.timeoutMs ?? READ_TIMEOUT_MS),
          body: JSON.stringify({
            model: opts.model,
            // Copying fields needs no reasoning; none is also the cheapest.
            reasoning: { effort: 'none' },
            store: false,
            max_output_tokens: 6000,
            instructions: READER_INSTRUCTIONS,
            input: `FACTS PANEL:\n${panel.slice(0, DRAFT_LIMITS.textChars)}\n\nINGREDIENT LIST:\n${ingredients.slice(0, DRAFT_LIMITS.textChars)}`,
            text: { format: { type: 'json_schema', name: 'supplement_label', strict: true, schema: DRAFT_JSON_SCHEMA } },
          }),
        });
      } catch (e) {
        return { kind: 'error', reason: e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'network' };
      }
      if (!res.ok) return { kind: 'error', reason: `status ${res.status}` };
      const body = (await res.json().catch(() => null)) as OpenAiResponse | null;
      const usage = { inputTokens: body?.usage?.input_tokens ?? 0, outputTokens: body?.usage?.output_tokens ?? 0 };
      if (body?.status && body.status !== 'completed') return { kind: 'error', reason: `response ${body.status}` };
      const message = body?.output?.find((o) => o.type === 'message');
      const out = message?.content?.find((c) => c.type === 'output_text')?.text;
      if (!out) return { kind: 'error', reason: message?.content?.some((c) => c.type === 'refusal') ? 'refusal' : 'empty' };
      let json: unknown;
      try {
        json = JSON.parse(out);
      } catch {
        return { kind: 'error', reason: 'not-json' };
      }
      const parsed = parseDraft(json);
      if (!parsed.ok) return { kind: 'error', reason: `schema ${parsed.error}` };
      return isNotALabel(parsed.draft) ? { kind: 'unreadable', usage } : { kind: 'read', draft: parsed.draft, usage };
    },
  };
}

/**
 * Local development and the Maestro flows only (LABEL_READER=fixture, never set in production):
 * answers every facts panel with the fictional Northfield Daily Whey label, without a model.
 */
export function fixtureReader(draft: LabelDraft): LabelReader {
  return {
    async read({ panel }) {
      const usage = { inputTokens: 0, outputTokens: 0 };
      return /\bfacts\b/i.test(panel) ? { kind: 'read', draft, usage } : { kind: 'unreadable', usage };
    },
  };
}

type OpenAiResponse = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
};
