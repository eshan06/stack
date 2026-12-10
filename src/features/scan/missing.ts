/**
 * The not-found screen's params for a record Clean cannot score. `missing`: the per-100 g values
 * an everyday food's record lacks (EVERYDAY_NEEDS), comma-separated, or "label" for a record
 * whose score cannot be worked out for another reason, such as no nutrition lines or ingredients
 * at all. `kind`: the food kind Clean scored it as, so a drink's values read per 100 mL.
 */
import { EVERYDAY_NEEDS, type EverydayNeed } from '../../core/clean';
import { FOOD_KINDS, type FoodKind } from '../../core/product';

export type Missing = EverydayNeed[] | 'label';

export function missingParam(missing: readonly EverydayNeed[] | 'label'): string {
  return missing === 'label' ? 'label' : missing.join(',');
}

export function readMissing(param: string | undefined): Missing {
  const keys = (param ?? '').split(',').filter((k): k is EverydayNeed => (EVERYDAY_NEEDS as readonly string[]).includes(k));
  return keys.length > 0 ? keys : 'label';
}

/** The kind param, or "food", which Clean also assumes when a record has none. */
export function readKind(param: string | undefined): FoodKind {
  return FOOD_KINDS.find((k) => k === param) ?? 'food';
}
