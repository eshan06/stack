import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { SETTLE_MS, resetTransitions } from '../../core/transitions';
import { ReadyProbe } from '../ReadyProbe';

let mockPath = '/welcome';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

const probe = (c: TestInstance) => c.queryAll((n) => n.props.testID === 'app-ready')[0];
const textOf = (n: TestInstance) => n.children.filter((k) => typeof k === 'string').join('');

describe('ReadyProbe', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPath = '/welcome';
  });
  afterEach(() => {
    resetTransitions();
    jest.useRealTimers();
  });

  it('shows "ready <path>" only once the intro is done and the navigation has settled, and hides at the next one', async () => {
    const root = createRoot();
    const render = (introDone: boolean) =>
      act(async () => {
        root.render(<ReadyProbe introDone={introDone} />);
      });
    const settle = () =>
      act(async () => {
        jest.advanceTimersByTime(SETTLE_MS);
      });

    await render(false);
    await settle();
    expect(probe(root.container)).toBeUndefined();

    await render(true);
    expect(textOf(probe(root.container))).toBe('ready /welcome');

    mockPath = '/onboarding/scan';
    await render(true);
    expect(probe(root.container)).toBeUndefined();
    await settle();
    expect(textOf(probe(root.container))).toBe('ready /onboarding/scan');
  });

  it('hides after A -> B -> A until the last settle resolves', async () => {
    const root = createRoot();
    const render = () =>
      act(async () => {
        root.render(<ReadyProbe introDone />);
      });
    const settle = () =>
      act(async () => {
        jest.advanceTimersByTime(SETTLE_MS);
      });
    await render();
    await settle();
    expect(textOf(probe(root.container))).toBe('ready /welcome');
    mockPath = '/onboarding/scan';
    await render();
    mockPath = '/welcome';
    await render();
    expect(probe(root.container)).toBeUndefined();
    await settle();
    expect(textOf(probe(root.container))).toBe('ready /welcome');
  });
});
