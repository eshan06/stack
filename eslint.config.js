// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const NAV_BAN = {
  name: 'expo-router',
  importNames: ['router', 'useRouter', 'Redirect', 'Link'],
  message: 'Navigate with nav and Redirect from src/ui/nav.tsx: they wait for the running screen transition.',
};

const TEXT_BAN = {
  name: 'react-native',
  importNames: ['Text', 'TextInput'],
  message: 'Use Text and TextInput from src/ui/Text, with the kind of text.',
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'ios/*', 'android/*', 'worker/*'],
  },
  {
    // Two imports app code must not use (one rule, so its paths list holds both; the two files
    // below each lift only their own ban).
    // - Screens change only through src/ui/nav.tsx, which waits for the running fade (see there).
    // - Every text names its kind, which caps how far large system text sizes grow it (src/ui/Text.tsx).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/__tests__/**'],
    rules: {
      'no-restricted-imports': ['error', { paths: [NAV_BAN, TEXT_BAN] }],
    },
  },
  {
    files: ['src/ui/nav.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [TEXT_BAN] }],
    },
  },
  {
    files: ['src/ui/Text.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [NAV_BAN] }],
    },
  },
  {
    // The scoring core is shared with the milestone 2 server: keep it free of app code.
    files: ['src/core/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-native', 'react-native-*', 'expo', 'expo-*', '@expo/*'], message: 'src/core must stay pure TypeScript.' },
            { group: ['../*'], message: 'src/core must not import app code.' },
          ],
        },
      ],
    },
  },
]);
