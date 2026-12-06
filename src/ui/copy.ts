/** Result wording. Voice: dry, short, confident; no exclamation marks; opinions, not diagnoses. */
import type { GainsResult, ProductCategory } from '../core/gains';

export function grams(value: number): string {
  return value >= 10 ? `${Math.round(value)} g` : `${Math.round(value * 10) / 10} g`;
}

export function verdictLine(gains: GainsResult, proteinG: number): string {
  if (gains.sources[0]?.source.id === 'collagen') return "Mostly collagen. It doesn't count.";
  switch (gains.band) {
    case 'good':
      return 'Built for lifting.';
    case 'caution':
      return `${grams(proteinG)} protein. Fine.`;
    default:
      return 'Not a protein pick.';
  }
}

export function comparedWith(category: ProductCategory): string {
  if (category === 'bar') return 'Scored against other bars';
  if (category === 'powder') return 'Scored against other powders';
  return 'Scored on the all-products scale';
}

export function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Serving sizes often shout ("1 BAR (60 g)"): lower-case every all-caps word. */
export function servingText(label: string): string {
  if (!/[a-z]/.test(label)) return label.toLowerCase();
  return label.replace(/\b[A-Z]{2,}\b/g, (word) => word.toLowerCase());
}

/** Product names typed in capitals ("CHOCOLATE CHIP ENERGY BAR") read better in sentence case. */
export function productName(name: string): string {
  if (/[a-z]/.test(name)) return name;
  const lower = name.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function qualityNote(quality: number, sourceKnown: boolean): string {
  if (!sourceKnown) return 'Not on the label, so it counts at 80 percent';
  if (quality >= 1) return 'Complete protein, counts in full';
  if (quality <= 0) return "Collagen doesn't count toward the score";
  return `Counts at ${Math.round(quality * 100)} percent`;
}

export function capFlag(gains: GainsResult): { title: string; detail: string } | null {
  if (gains.capReasons.length === 0) return null;
  const listed = gains.capReasons.map(sentenceCase).join(', ');
  const creatineOnly = gains.capReasons.every((r) => r.startsWith('creatine'));
  return {
    title: creatineOnly ? 'Lists creatine' : 'Lists free amino acids',
    detail: `${listed}. Label protein can count these, so the score stops at 70.`,
  };
}
