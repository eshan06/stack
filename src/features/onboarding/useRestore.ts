/**
 * "Restore a purchase" on Welcome and the paywall, and "Restore purchases" on Subscription.
 * An active plan opens the app by itself (the root layout follows the Access state); anything
 * else says why in a toast.
 */
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccess } from '../../data/Access';
import { useToast } from '../../ui/Toast';
import { colors } from '../../ui/theme';

export function useRestore(where: 'welcome' | 'paywall' | 'subscription') {
  const { restore } = useAccess();
  const insets = useSafeAreaInsets();
  const [restoring, setRestoring] = useState(false);
  const [toast, show] = useToast();

  const run = async () => {
    if (restoring) return;
    setRestoring(true);
    const e = await restore(where);
    setRestoring(false);
    if (!e) {
      show({ title: "Couldn't reach the App Store", detail: 'Check your connection and try again.', icon: 'cloudOff', color: colors.caution });
    } else if (!e.active) {
      show({
        title: 'Nothing to restore',
        detail: e.ever ? 'The plan on this Apple Account has ended.' : 'No stack plan on this Apple Account.',
        icon: 'info',
        color: colors.muted,
      });
    } else if (where === 'subscription') {
      show({ title: 'Restored', detail: 'Your plan is on this phone.', icon: 'check', color: colors.good });
    }
  };

  // Above the footer's pill and link.
  const toastBottom = Math.max(insets.bottom - 4, 16) + (where === 'subscription' ? 8 : 112);
  return { restore: () => void run(), restoring, toast, toastBottom };
}
