// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'ios/*', 'android/*', 'worker/*'],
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
