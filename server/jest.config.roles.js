/** Jest config for the roles/permissions suite: transpile-only (no type-check
 *  in the worker) so it fits in a small container. Types are checked
 *  separately by `tsc --noEmit`. */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: __dirname,
  roots: ['<rootDir>/test'],
  setupFiles: ['<rootDir>/test/setup.ts'],
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  globals: {
    'ts-jest': {
      isolatedModules: true,
      diagnostics: false,
      tsconfig: { target: 'ES2020', module: 'commonjs', esModuleInterop: true, skipLibCheck: true, resolveJsonModule: true },
    },
  },
};
