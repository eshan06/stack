import path from 'path';

// Public contract: Metro's resolver blockList decides which files Metro watches and serves.
// Oracle: the end-to-end folder must be blocked, app code and dependencies must not be.
const config = require('../../metro.config.js');

function blocked(file: string): boolean {
  const list = config.resolver.blockList;
  return (Array.isArray(list) ? list : [list]).some((re: RegExp) => re.test(file));
}

const root = path.resolve(__dirname, '../..');

describe('metro config', () => {
  it('blocks the end-to-end media folder', () => {
    expect(blocked(path.join(root, '.maestro/media/label.jpg'))).toBe(true);
  });

  it('keeps app code and dependencies', () => {
    expect(blocked(path.join(root, 'src/app/_layout.tsx'))).toBe(false);
    expect(blocked(path.join(root, 'node_modules/expo-router/build/index.js'))).toBe(false);
  });
});
