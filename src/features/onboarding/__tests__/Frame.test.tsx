import { act, type ReactNode } from 'react';
import { Text } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { colors, layout } from '../../../ui/theme';
import { Frame } from '../Frame';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

async function render(node: ReactNode) {
  const root = createRoot();
  await act(async () => {
    root.render(node as never);
  });
  return root.container;
}

const find = (c: TestInstance, id: string) => c.queryAll((n) => n.props.testID === id)[0];
const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(9).filter(Boolean));

describe('Frame top backing', () => {
  const footer = <Text>footer</Text>;

  it('draws a solid backing over the scroll, covering the status bar and the step bar', async () => {
    const c = await render(
      <Frame testID="screen" step={{ at: 1, of: 2 }} footer={footer}>
        <Text>content</Text>
      </Frame>,
    );
    const screen = find(c, 'screen');
    const kids = screen.children.filter((k): k is TestInstance => typeof k !== 'string');
    const scrollAt = kids.findIndex((k) => k.type === 'RCTScrollView');
    const backingAt = kids.findIndex((k) => k.props.testID === 'top-backing');
    expect(scrollAt).toBeGreaterThanOrEqual(0);
    // Later siblings draw over earlier ones.
    expect(backingAt).toBeGreaterThan(scrollAt);

    const backing = flat(kids[backingAt].props.style);
    expect(backing).toMatchObject({ position: 'absolute', top: 0, backgroundColor: colors.background });
    // Status bar inset (20) + 6 gap + the bar's 44 height.
    expect(backing.height).toBe(20 + 6 + layout.iconButton);
  });

  it('starts the content exactly where the backing fade ends, so the top of the scroll is unchanged', async () => {
    const c = await render(
      <Frame testID="screen" step={{ at: 1, of: 2 }} footer={footer}>
        <Text>content</Text>
      </Frame>,
    );
    const backing = flat(find(c, 'top-backing').props.style);
    const fade = flat(c.queryAll((n) => n.type === 'LinearGradient')[0].props.style);
    const scroll = c.queryAll((n) => n.type === 'RCTScrollView')[0];
    const padding = flat(scroll.props.contentContainerStyle).paddingTop;
    expect((fade.top as number) + (fade.height as number)).toBe(padding);
    expect(fade.top).toBe(backing.height);
  });

  it('covers the status bar on screens without a step bar, and never covers the first content', async () => {
    const c = await render(
      <Frame testID="screen" footer={footer}>
        <Text>content</Text>
      </Frame>,
    );
    const backing = flat(find(c, 'top-backing').props.style);
    const scroll = c.queryAll((n) => n.type === 'RCTScrollView')[0];
    const padding = flat(scroll.props.contentContainerStyle).paddingTop as number;
    expect(backing.height).toBe(20);
    expect(backing.height as number).toBeLessThanOrEqual(padding);
  });
});
