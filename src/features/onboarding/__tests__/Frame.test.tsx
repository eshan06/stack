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
      <Frame testID="screen" progress={0.5} footer={footer}>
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
      <Frame testID="screen" progress={0.5} footer={footer}>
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

describe('Frame step bar', () => {
  it('is one continuous bar filled to the screen\'s place, with no step count', async () => {
    const c = await render(
      <Frame testID="screen" progress={0.3} footer={<Text>footer</Text>}>
        <Text>content</Text>
      </Frame>,
    );
    const bar = find(c, 'step-bar');
    expect(bar.props.accessibilityRole).toBe('progressbar');
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 30 });
    const fill = bar.children.filter((k): k is TestInstance => typeof k !== 'string')[0];
    expect(flat(fill.props.style)).toMatchObject({ width: '30%', backgroundColor: colors.good });
    // No "3 of 10" anywhere.
    expect(c.queryAll((n) => n.type === 'Text' && /\bof\b/.test(String(n.children.join(''))))).toHaveLength(0);
  });

  it('lays out with no footer, as Building does, and reports the footer height when there is one', async () => {
    const heights: number[] = [];
    const bare = await render(
      <Frame testID="screen">
        <Text>content</Text>
      </Frame>,
    );
    expect(find(bare, 'screen')).toBeTruthy();
    const c = await render(
      <Frame testID="screen" footer={<Text>footer</Text>} onFooterHeight={(h) => heights.push(h)}>
        <Text>content</Text>
      </Frame>,
    );
    const footer = c.queryAll((n) => typeof n.props.onLayout === 'function')[0];
    await act(async () => {
      footer.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 252 } } });
    });
    expect(heights).toEqual([252]);
  });
});
