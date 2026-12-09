import { END_TO_END_ARGUMENT, quietLogBoxForEndToEnd } from '../endToEnd';

// Contract (the end-to-end flows and their launch argument): only a development build launched
// with `-stackE2E 1` turns LogBox notifications off; any other session keeps them.
// Rejects: a release build or an ordinary development session losing its LogBox notifications.
const logBox = () => ({ ignoreAllLogs: jest.fn() });
const args = (values: Record<string, unknown>) => (key: string) => values[key];

describe('LogBox in end-to-end sessions', () => {
  it('turns notifications off in a development build launched by a flow', () => {
    const box = logBox();
    expect(quietLogBoxForEndToEnd(true, args({ [END_TO_END_ARGUMENT]: '1' }), box)).toBe(true);
    expect(box.ignoreAllLogs).toHaveBeenCalledWith(true);
  });

  it('accepts the argument as the number the launch argument can arrive as', () => {
    const box = logBox();
    expect(quietLogBoxForEndToEnd(true, args({ [END_TO_END_ARGUMENT]: 1 }), box)).toBe(true);
  });

  it('keeps notifications in an ordinary development session', () => {
    for (const value of [undefined, null, '', '0', 'true']) {
      const box = logBox();
      expect(quietLogBoxForEndToEnd(true, args({ [END_TO_END_ARGUMENT]: value }), box)).toBe(false);
      expect(box.ignoreAllLogs).not.toHaveBeenCalled();
    }
  });

  it('never changes anything in a release build, even with the argument', () => {
    const box = logBox();
    const read = jest.fn(args({ [END_TO_END_ARGUMENT]: '1' }));
    expect(quietLogBoxForEndToEnd(false, read, box)).toBe(false);
    expect(box.ignoreAllLogs).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });
});
