const path = require('path');

// Ruta absoluta a la raíz del proyecto (la carpeta de arriba de test/).
const root = path.resolve(__dirname , '..');

const base = {
  rootDir: root,
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json', diagnostics: false }] },
};
const conDb = { setupFiles: ['<rootDir>/test/support/env.db.ts'] };

module.exports = {
  rootDir: root,
  testTimeout: 30000,
  collectCoverageFrom: ['<rootDir>/src/**/*.ts', '!<rootDir>/src/database/**', '!<rootDir>/src/main.ts'],
  coverageDirectory: '<rootDir>/coverage',
  projects: [
    { ...base, displayName: 'unit', testMatch: ['<rootDir>/test/unit/**/*.spec.ts'], setupFiles: ['<rootDir>/test/support/env.ts'] },
    { ...base, ...conDb, displayName: 'integration', testMatch: ['<rootDir>/test/integration/**/*.int-spec.ts'] },
    { ...base, ...conDb, displayName: 'e2e', testMatch: ['<rootDir>/test/e2e/**/*.e2e-spec.ts'] },
  ],
};