// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'ios/*', 'android/*', 'worker/*'],
  },
  {
    // Screens change only through src/ui/nav.tsx, which waits for the running fade (see there).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/ui/nav.tsx', 'src/**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo-router',
              importNames: ['router', 'useRouter', 'Redirect', 'Link'],
              message: 'Navigate with nav and Redirect from src/ui/nav.tsx: they wait for the running screen transition.',
            },
          ],
        },
      ],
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
