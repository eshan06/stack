/**
 * The gate the root stack is drawn for (src/ui/RootStack.tsx), so a link can pick its screen when
 * it runs (src/app/+native-intent.tsx). A link must never ask for a screen that gate hides: the
 * router would open it and the gate would swap it out in the middle of its fade, and iOS then warns
 * "Sending `onAnimatedValueUpdate` with no listeners registered" (src/core/transitions.ts).
 */
import type { Gate } from '../data/accessStore';

let drawn: Gate | null = null;

/** RootStack calls this whenever it draws the stack for a gate. */
export function setDrawnGate(gate: Gate): void {
  drawn = gate;
}

/** The gate the stack is drawn for, or null before it is first drawn. */
export function drawnGate(): Gate | null {
  return drawn;
}

/** The first screen of what a gate opens: where a screen it hides sends you. */
export function homeOf(gate: Gate): '/' | '/welcome' | '/paywall' {
  return gate === 'open' ? '/' : gate === 'welcome' ? '/welcome' : '/paywall';
}

/**
 * Where Account and its sheets go once they are done or have nothing to show: Profile in the app,
 * or the first screen of what the gate shows (the paywall) when they were opened from there.
 */
export function accountHome(): '/profile' | '/welcome' | '/paywall' {
  const gate = drawnGate();
  if (gate === null || gate === 'open') return '/profile';
  return gate === 'welcome' ? '/welcome' : '/paywall';
}

/** For tests. */
export function resetDrawnGate(): void {
  drawn = null;
}
