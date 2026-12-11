// Tests run the app through the React Compiler, as the phone does. Without it they missed a
// crash that only compiled code had.
const preset = require('jest-expo/jest-preset');

const KEY = '\\.[jt]sx?$';
const [transformer, options] = preset.transform[KEY];

module.exports = {
  preset: 'jest-expo',
  transform: {
    [KEY]: [
      transformer,
      { ...options, caller: { ...options.caller, supportsReactCompiler: true } },
    ],
  },
  testPathIgnorePatterns: ['/node_modules/', '/supabase/', '/ios/', '/android/'],
};
