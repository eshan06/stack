/**
 * Asks "Did you buy it?" (src/app/bought.tsx) when the app comes back to the foreground after a
 * swap's store opened, or opens again after iOS closed it meanwhile (buyCheck.ts). Only while the
 * app is open to this person and the scan log has loaded, so the sheet knows what is in the stack;
 * the buy is taken as the sheet opens, so it is asked once.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAccess } from '../../data/Access';
import { useLog } from '../../data/LogState';
import { nav } from '../../ui/nav';
import { setAsking, takeBuy, waitingBuy } from './buyCheck';

export function BuyQuestion() {
  const { gate } = useAccess();
  const { loaded } = useLog();
  useEffect(() => {
    if (gate !== 'open' || !loaded) return;
    let live = true;
    const ask = async () => {
      if (!(await waitingBuy(Date.now())) || !live) return;
      const buy = await takeBuy();
      if (!buy || !live) return;
      setAsking(buy);
      void nav.push('/bought');
    };
    // A buy from before iOS closed the app.
    void ask();
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      if (state === 'active' && away) {
        away = false;
        void ask();
      }
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [gate, loaded]);
  return null;
}
