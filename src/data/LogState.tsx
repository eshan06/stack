/**
 * The scan log, read once and again after every write, as the screens show it (logView.ts):
 * the saved stack and its score, the best swaps, the weekly scores and the scan history.
 * Everything is scored again whenever the rules or the avoid list change.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import type { ProductRef, StackAction } from '../core/stack';
import { inStack } from '../core/stack';
import { offsetAt } from '../core/weeks';
import { useAppState } from './AppState';
import { buildLogView, EMPTY_HISTORY, type LogView } from './logView';
import type { LogHistory, SwapChanges } from './scanLog';
import { onLogChange, scanLog } from './scanLogStore';

type LogState = LogView & {
  /** False until the log has been read once. */
  loaded: boolean;
  /** False when this phone cannot open the log: the stack and Progress cannot be kept. */
  available: boolean;
  history: LogHistory;
  now: number;
  isInStack: (ref: ProductRef) => boolean;
  /** Adds or removes a product; resolves the event's id for Undo, or null when nothing changed. */
  changeStack: (ref: ProductRef, action: StackAction) => Promise<number | null>;
  undoStackChange: (id: number) => Promise<void>;
  /** Takes back several changes at once: stack events and a swap made (a bought swap's Undo). */
  undoChanges: (changes: Pick<SwapChanges, 'swap' | 'stackEvents'>) => Promise<void>;
};

const Context = createContext<LogState | null>(null);

export function LogStateProvider({ children }: { children: ReactNode }) {
  const { ready, rules, avoidList, catalog } = useAppState();
  const [history, setHistory] = useState<LogHistory>(EMPTY_HISTORY);
  const [loaded, setLoaded] = useState(false);
  const [available, setAvailable] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    let reading = false;
    let again = false;
    const read = async () => {
      // One read at a time; writes that land during a read ask for one more.
      if (reading) {
        again = true;
        return;
      }
      reading = true;
      do {
        again = false;
        const log = await scanLog();
        const next = log ? await log.history().catch(() => null) : null;
        if (cancelled) return;
        setAvailable(!!log);
        if (next) setHistory(next);
        setNow(Date.now());
        setLoaded(true);
      } while (again && !cancelled);
      reading = false;
    };
    void read();
    const stop = onLogChange(() => void read());
    // A new day or week starts while the app sits in the background.
    const sub = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => {
      cancelled = true;
      stop();
      sub.remove();
    };
  }, []);

  const view = useMemo(
    () => buildLogView(history, { rules, avoid: avoidList, catalog, now, nowOffset: offsetAt(now) }),
    [history, rules, avoidList, catalog, now],
  );

  const isInStack = useCallback((ref: ProductRef) => inStack(history.stackEvents, ref), [history]);

  const changeStack = useCallback(async (ref: ProductRef, action: StackAction) => {
    const log = await scanLog();
    if (!log) return null;
    return log.stackChange(ref, action).catch(() => null);
  }, []);

  const undoStackChange = useCallback(async (id: number) => {
    const log = await scanLog();
    await log?.undoStackEvent(id).catch(() => {});
  }, []);

  const undoChanges = useCallback(async (changes: Pick<SwapChanges, 'swap' | 'stackEvents'>) => {
    const log = await scanLog();
    await log?.undoChanges(changes).catch(() => {});
  }, []);

  const value = useMemo<LogState>(
    () => ({ ...view, loaded: loaded && ready, available, history, now, isInStack, changeStack, undoStackChange, undoChanges }),
    [view, loaded, ready, available, history, now, isInStack, changeStack, undoStackChange, undoChanges],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLog(): LogState {
  const value = useContext(Context);
  if (!value) throw new Error('useLog needs LogStateProvider');
  return value;
}
