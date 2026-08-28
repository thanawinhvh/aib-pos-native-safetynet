// ts-jest spike for the SafetyNet hackathon plan — pure-TS money-module tests
// only, no jest-expo, no native runtime. Stubs below cut the RN import graph
// (client.ts → expo-constants/react-native, settings.ts → async-storage).
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/jest.setup.js'],
  testMatch: ['<rootDir>/src/**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        // Expo's base tsconfig targets bundler resolution; jest runs plain
        // node+commonjs, so override just for tests.
        tsconfig: {
          module: 'commonjs',
          moduleResolution: 'node',
          customConditions: null,
          verbatimModuleSyntax: false,
          jsx: 'react-jsx',
          types: ['jest', 'node'],
        },
      },
    ],
  },
  moduleNameMapper: {
    '^expo-constants$': '<rootDir>/test/stubs/expo-constants.js',
    '^react-native$': '<rootDir>/test/stubs/react-native.js',
    '^@react-native-async-storage/async-storage$': '<rootDir>/test/stubs/async-storage.js',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
