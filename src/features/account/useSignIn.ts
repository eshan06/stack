/**
 * Signing in from a screen: one at a time, and a toast when Apple, Google or the API cannot be
 * reached (approved accounts board 3). Closing the provider's own sheet shows nothing.
 */
import { useState } from 'react';

import type { Provider } from '../../core/account';
import { useAccount, type SignInFrom, type SignInResult } from '../../data/account/Account';
import { useToast } from '../../ui/Toast';
import { colors } from '../../ui/theme';

export const SIGN_IN_FAILED = {
  title: "Couldn't sign in",
  detail: 'Check your connection and try again.',
  icon: 'wifiOff',
  color: colors.bad,
} as const;

export function useSignIn(from: SignInFrom, done: (result: Extract<SignInResult, { kind: 'signed-in' | 'no-account' }>, provider: Provider) => void) {
  const { signIn } = useAccount();
  const [busy, setBusy] = useState(false);
  const [toast, show] = useToast();

  const run = async (provider: Provider) => {
    if (busy) return;
    setBusy(true);
    show(null);
    const result = await signIn(provider, from);
    setBusy(false);
    if (result.kind === 'failed') show(SIGN_IN_FAILED);
    else if (result.kind !== 'cancelled') done(result, provider);
  };

  return { signIn: (provider: Provider) => void run(provider), busy, toast, show };
}
