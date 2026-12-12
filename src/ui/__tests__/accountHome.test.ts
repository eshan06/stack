import { accountHome, resetDrawnGate, setDrawnGate } from '../drawnGate';

// Public behavior: Account and its sheets (Sign out, Delete account) go back to where they were
// opened from once they are done. Oracle: the paywall's footer opens them before a plan is active,
// when Profile is not routable (src/ui/RootStack.tsx). Rejects: sending someone on the paywall to
// Profile, which the gate would bounce mid-fade.

afterEach(resetDrawnGate);

describe('accountHome', () => {
  it('is Profile in the app, and the paywall before a plan is active', () => {
    setDrawnGate('open');
    expect(accountHome()).toBe('/profile');
    setDrawnGate('paywall');
    expect(accountHome()).toBe('/paywall');
    setDrawnGate('welcome');
    expect(accountHome()).toBe('/welcome');
  });

  it('is Profile before the stack is first drawn', () => {
    expect(accountHome()).toBe('/profile');
  });
});
