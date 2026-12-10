import { CHECKIN_TITLE } from '../../../core/checkin';
import { previewLabel } from '../NotificationPreview';

describe('previewLabel', () => {
  it('ends a title with a full stop when it has none', () => {
    expect(previewLabel('The reminder, on Dec 11', 'Your trial ends tomorrow', 'Keep it or cancel.')).toBe(
      'The reminder, on Dec 11: Your trial ends tomorrow. Keep it or cancel.',
    );
  });

  it('never adds a second full stop to a title that already ends a sentence', () => {
    expect(previewLabel('The monthly check-in, first on Jan 3', CHECKIN_TITLE, 'Your stack score.')).toBe(
      'The monthly check-in, first on Jan 3: Your stack, a month on. Your stack score.',
    );
    expect(previewLabel('A', 'Ready?', 'B')).toBe('A: Ready? B');
  });
});
