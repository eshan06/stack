/**
 * The toast the Stack tab shows when it opens after a change made elsewhere: "Add to stack" on a
 * result, or a swap bought, ends on the Stack tab, and the change's Undo waits there. One notice
 * at a time; the Stack tab takes it once.
 */
import { useEffect, useState } from 'react';

import type { ProductRef } from '../../core/stack';

export type StackNotice = {
  title: string;
  detail: string;
  kind: 'saved' | 'swapped';
  /** What Undo takes back: these stack events, and this swap-made row when there is one. */
  undo: { stackEvents: number[]; swap: number | null };
  /** The product whose result Undo opens again; null to stay on the Stack tab. */
  reopen: ProductRef | null;
};

let pending: StackNotice | null = null;
const listeners = new Set<() => void>();

/** Leaves a notice for the Stack tab. */
export function postStackNotice(notice: StackNotice): void {
  pending = notice;
  for (const l of listeners) l();
}

/** The waiting notice, once: a second call returns null. */
export function takeStackNotice(): StackNotice | null {
  const n = pending;
  pending = null;
  return n;
}

/** Calls `onNotice` with each notice posted while `active` (the Stack tab is in focus), and any waiting one. */
export function useStackNotice(active: boolean, onNotice: (n: StackNotice) => void): void {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const n = takeStackNotice();
    if (n) onNotice(n);
  }, [active, tick, onNotice]);
}
