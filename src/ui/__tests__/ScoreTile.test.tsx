import { act } from 'react';
import { StyleSheet } from 'react-native';
import { createRoot } from 'test-renderer';

import { CleanTile, ScoreTile } from '../ScoreTile';
import { colors, tint } from '../theme';

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => {
    root.render(element);
  });
  const texts = root.container.queryAll((n) => n.type === 'Text');
  const tile = root.container.queryAll((n) => n.type === 'View')[0];
  return {
    texts: texts.map((t) => ({ text: [t.props.children].flat().join(''), label: t.props.accessibilityLabel, style: StyleSheet.flatten(t.props.style), scaling: t.props.allowFontScaling })),
    tile: { style: StyleSheet.flatten(tile.props.style), label: tile.props.accessibilityLabel },
  };
}

describe('ScoreTile', () => {
  it.each([
    [90, colors.good],
    [80, colors.good],
    [79, colors.caution],
    [50, colors.caution],
    [49, colors.bad],
    [0, colors.bad],
  ])('shows Clean %i in its band colour on a tint of it', async (clean, color) => {
    const { texts, tile } = await render(<ScoreTile clean={clean} />);
    expect(texts).toHaveLength(1);
    expect(texts[0]).toMatchObject({ text: String(clean), label: `Clean ${clean}`, style: { color } });
    expect(tile.style.backgroundColor).toBe(tint(color, 0.14));
  });

  it('shows a dash on the plain tile when there is no Clean score, and never a number', async () => {
    const { texts, tile } = await render(<ScoreTile clean={null} />);
    expect(texts[0]).toMatchObject({ text: '–', label: 'No Clean score', style: { color: colors.muted } });
    expect(tile.style.backgroundColor).toBe(colors.surface2);
  });

  it('shows "?" for a kind nobody has scanned yet', async () => {
    const { texts, tile } = await render(<ScoreTile clean={null} unscanned />);
    expect(texts[0]).toMatchObject({ text: '?', label: 'Not scanned yet', style: { color: colors.muted } });
    expect(tile.style.backgroundColor).toBe(colors.surface2);
  });

  it('greys the number when it does not count', async () => {
    const { texts } = await render(<ScoreTile clean={92} muted />);
    expect(texts[0].style.color).toBe(colors.muted);
  });

  it.each([
    ['row', 48],
    ['small', 40],
    ['mini', 36],
  ] as const)('is a %s tile of %i px that keeps its size at every text size', async (size, box) => {
    const { texts, tile } = await render(<ScoreTile clean={100} size={size} />);
    expect(tile.style).toMatchObject({ width: box, height: box });
    expect(texts[0].scaling).toBe(false);
  });
});

describe('CleanTile', () => {
  it('labels the number CLEAN and reads it out once', async () => {
    const { texts, tile } = await render(<CleanTile clean={37} />);
    expect(texts.map((t) => t.text)).toEqual(['CLEAN', '37']);
    expect(texts[1].style.color).toBe(colors.bad);
    expect(tile).toMatchObject({ label: 'Clean 37', style: { height: 64, backgroundColor: tint(colors.bad, 0.14) } });
  });

  it('shows a dash for a product with no Clean score', async () => {
    const { texts, tile } = await render(<CleanTile clean={null} />);
    expect(texts.map((t) => t.text)).toEqual(['CLEAN', '–']);
    expect(tile).toMatchObject({ label: 'No Clean score', style: { backgroundColor: colors.surface2 } });
  });
});
