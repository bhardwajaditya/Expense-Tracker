module.exports = {
  preset: 'jest-expo',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: {
    // Substitute the device driver with the Node driver in tests.
    // 1. Alias form: @/db/driver
    '^@/db/driver$': '<rootDir>/src/db/driver.node.ts',
    // 2. Relative import from within src/db/: ./driver
    '^\\./driver$': '<rootDir>/src/db/driver.node.ts',
    // 3. Relative import from sibling/cousin dirs: ../db/driver, ../../db/driver, etc.
    '^(\\.\\./)+db/driver$': '<rootDir>/src/db/driver.node.ts',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};
