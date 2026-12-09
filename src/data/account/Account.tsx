/**
 * The optional account (Amendment 6): signed in with Apple or Google, or not. Signed in, the
 * phone's stack, scan history, avoid list and onboarding answers are backed up a moment after
 * every change, at launch, and when the app comes back to the front, and signing in takes in any
 * backup the account already has (engine.ts, sync.ts).
 *
 * Signing out keeps everything on the phone and stops backing up. Deleting the account deletes
 * the API's copy (and revokes the Apple sign-in there), then signs out; the phone keeps its copy.
 */
import * as Crypto from 'expo-crypto';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import type { Provider } from '../../core/account';
import { useAccess } from '../Access';
import { useAppState } from '../AppState';
import { onLogChange, scanLog } from '../scanLogStore';
import { track } from '../telemetry';
import * as api from './accountApi';
import { forgetAccount, loadAccount, saveAccount, saveSession } from './accountStore';
import { AccountEngine, type AccountView, type SignInFrom, type SignInResult } from './engine';
import { credentialFrom } from './providers';
import type { SyncResult } from './sync';

export type { AccountView, SignInFrom, SignInResult } from './engine';

type Account = AccountView & {
  /** Opens the provider's sheet and signs in. Welcome finds an account but never makes one. */
  signIn: (provider: Provider, from: SignInFrom) => Promise<SignInResult>;
  /** The backup routine started last, or a new one: Bringing your stack back waits on it. */
  whenSynced: () => Promise<SyncResult>;
  /** Backs up anything waiting (a few seconds at most), then signs out; the phone keeps its copy. */
  signOut: () => Promise<void>;
  /** Deletes the account and its backup on the API, then signs out. */
  deleteAccount: () => Promise<api.DoneOutcome>;
};

const Context = createContext<Account | null>(null);

function makeEngine(): AccountEngine {
  return new AccountEngine({
    api,
    store: { load: loadAccount, saveSession, saveAccount, forget: forgetAccount },
    log: scanLog,
    credential: credentialFrom,
    hash: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
    track,
    now: Date.now,
  });
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const { avoidList, replaceAvoidList } = useAppState();
  const { kinds, goals, workouts, weekly, blockers, restoreAnswers, identify } = useAccess();
  const [engine] = useState(makeEngine);
  const view = useSyncExternalStore(engine.subscribe, engine.getView);

  // In declaration order: the host and the settings are in place before the launch check.
  useEffect(() => engine.setHost({ replaceAvoidList, restoreAnswers, identify }), [engine, replaceAvoidList, restoreAnswers, identify]);
  useEffect(
    () => engine.setSettings({ avoid: avoidList, answers: { kinds, goals, workouts, weekly, blockers } }),
    [engine, avoidList, kinds, goals, workouts, weekly, blockers],
  );
  useEffect(() => {
    void engine.start();
    const offLog = onLogChange(() => engine.changed());
    const front = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') engine.foreground();
    });
    return () => {
      offLog();
      front.remove();
      engine.dispose();
    };
  }, [engine]);

  const value = useMemo<Account>(
    () => ({
      ...view,
      signIn: (provider, from) => engine.signIn(provider, from),
      whenSynced: () => engine.whenSynced(),
      signOut: () => engine.signOut(),
      deleteAccount: () => engine.deleteAccount(),
    }),
    [view, engine],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccount(): Account {
  const value = useContext(Context);
  if (!value) throw new Error('useAccount needs AccountProvider');
  return value;
}
