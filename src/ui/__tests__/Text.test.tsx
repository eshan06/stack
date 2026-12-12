import { act } from 'react';
import { createRoot } from 'test-renderer';

import { PictureText, Text, TextInput, useAccessibilityText } from '../Text';
import { fontScaleProps, maxFontScale, type TextKind } from '../theme';

// The system text size, as React Native reports it: 1 at the default, 3.571 at the largest
// accessibility size (AX5). Each test sets it.
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

beforeEach(() => {
  mockFontScale = 1;
});

/** The props the screen's Text hands to React Native's. */
async function nativeProps(element: React.ReactElement, native: 'Text' | 'TextInput') {
  const root = createRoot();
  await act(async () => {
    root.render(element);
  });
  const found = root.container.queryAll((n) => n.type === native)[0];
  if (!found) throw new Error('no native text rendered');
  return found.props;
}

const KINDS: TextKind[] = ['score', 'display', 'title', 'body', 'label', 'button', 'chart', 'tab', 'fixed'];

describe('Text', () => {
  it.each(KINDS)('passes the %s cap to React Native', async (kind) => {
    const props = await nativeProps(<Text kind={kind}>Clean 37</Text>, 'Text');
    expect({ allowFontScaling: props.allowFontScaling, maxFontSizeMultiplier: props.maxFontSizeMultiplier }).toEqual(
      kind === 'fixed' ? { allowFontScaling: false, maxFontSizeMultiplier: undefined } : { allowFontScaling: undefined, maxFontSizeMultiplier: maxFontScale[kind] },
    );
  });

  it('keeps every other prop', async () => {
    const props = await nativeProps(
      <Text kind="body" numberOfLines={2} testID="name" style={{ fontSize: 15 }}>
        Whipped Protein Snack
      </Text>,
      'Text',
    );
    expect(props).toMatchObject({ numberOfLines: 2, testID: 'name', style: { fontSize: 15 } });
  });

  it('caps a TextInput the same way', async () => {
    const props = await nativeProps(<TextInput kind="body" value="eggs" />, 'TextInput');
    expect(props.maxFontSizeMultiplier).toBe(maxFontScale.body);
  });
});

// React Native's font scale at each iOS text size (RCTAccessibilityManager.mm).
const SIZES = { default: 1, xxxl: 1.353, ax1: 1.786, ax2: 2.143, ax5: 3.571 } as const;

describe('Text at the accessibility sizes', () => {
  it.each([
    ['default', false],
    ['xxxl', false],
    ['ax1', true],
    ['ax2', true],
    ['ax5', true],
  ] as const)('at %s, says the layout should make room: %s', async (size, big) => {
    mockFontScale = SIZES[size];
    let seen: boolean | undefined;
    function Probe() {
      seen = useAccessibilityText();
      return null;
    }
    await nativeProps(
      <>
        <Probe />
        <Text kind="body">x</Text>
      </>,
      'Text',
    );
    expect(seen).toBe(big);
  });

  it('keeps a line limit at the standard sizes', async () => {
    mockFontScale = SIZES.xxxl;
    const props = await nativeProps(<Text kind="body" lines={1}>Whipped Protein Snack</Text>, 'Text');
    expect(props.numberOfLines).toBe(1);
  });

  it('lifts a line limit at the accessibility sizes, so a name shows whole', async () => {
    mockFontScale = SIZES.ax5;
    const props = await nativeProps(<Text kind="body" lines={1}>Whipped Protein Snack</Text>, 'Text');
    expect(props.numberOfLines).toBeUndefined();
  });

  it('keeps text drawn in a picture at its size, whatever the system size', async () => {
    mockFontScale = SIZES.ax5;
    let seen: boolean | undefined;
    function Probe() {
      seen = useAccessibilityText();
      return null;
    }
    const props = await nativeProps(
      <PictureText>
        <Probe />
        <Text kind="title" lines={1}>Clean 92</Text>
      </PictureText>,
      'Text',
    );
    expect({ allowFontScaling: props.allowFontScaling, numberOfLines: props.numberOfLines, big: seen }).toEqual({
      allowFontScaling: false,
      numberOfLines: 1,
      big: false,
    });
  });
});

describe('maxFontScale', () => {
  it('lets large type grow least: score, then display, then title, then reading text', () => {
    expect(maxFontScale.score).toBeLessThanOrEqual(maxFontScale.display);
    expect(maxFontScale.display).toBeLessThanOrEqual(maxFontScale.title);
    expect(maxFontScale.title).toBeLessThanOrEqual(maxFontScale.body);
  });

  it('lets reading text, labels and buttons reach the second accessibility size (AX2, 33 of 17 pt)', () => {
    for (const kind of ['body', 'label', 'button'] as const) expect(maxFontScale[kind]).toBeGreaterThanOrEqual(33 / 17);
  });

  it('never shrinks a kind below its size at the default text size', () => {
    for (const cap of Object.values(maxFontScale)) expect(cap).toBeGreaterThanOrEqual(1);
  });

  it('turns scaling off only for fixed text', () => {
    expect(fontScaleProps('fixed')).toEqual({ allowFontScaling: false });
    expect(fontScaleProps('tab')).toEqual({ maxFontSizeMultiplier: maxFontScale.tab });
  });
});
