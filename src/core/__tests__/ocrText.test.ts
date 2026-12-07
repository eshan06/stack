import { linesToText, OCR_MAX_CHARS, type OcrLine } from '../ocrText';

const line = (text: string, x: number, y: number, height = 0.02, width = 0.2): OcrLine => ({ text, x, y, width, height });

describe('linesToText', () => {
  it('joins a row the recognizer split into name and amount, top to bottom', () => {
    const text = linesToText([
      line('25 g', 0.6, 0.301),
      line('Supplement Facts', 0.1, 0.1, 0.04),
      line('Protein', 0.1, 0.3),
      line('Calories', 0.1, 0.25),
      line('120', 0.6, 0.249),
    ]);
    expect(text).toBe('Supplement Facts\nCalories  120\nProtein  25 g');
  });

  it('keeps rows apart when lines are a full line height away', () => {
    expect(linesToText([line('A', 0, 0.1), line('B', 0, 0.12)])).toBe('A\nB');
  });

  it('drops empty lines and caps the length', () => {
    expect(linesToText([line('  ', 0, 0.1), line('x', 0, 0.2, 0)])).toBe('');
    const long = Array.from({ length: 400 }, (_, i) => line('a'.repeat(30), 0, i * 0.05));
    expect(linesToText(long)).toHaveLength(OCR_MAX_CHARS);
  });
});
