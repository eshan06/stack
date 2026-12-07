/* global jest */
// Native modules have no implementation under Jest: use the libraries' own mocks.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));
// expo-sqlite has no implementation under Jest; the scan log itself is tested on node:sqlite.
jest.mock('./src/data/scanLogStore', () => ({ scanLog: () => Promise.resolve(null), deleteScanLogFile: () => Promise.resolve() }));
