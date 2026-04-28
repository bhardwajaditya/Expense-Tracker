module.exports = {
  preset: 'jest-expo',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: {
    // Substitute the device driver with the Node driver in tests.
    // Matches both the alias form (@/db/driver) and relative import (./driver from within src/db/).
    '^@/db/driver$': '<rootDir>/src/db/driver.node.ts',
    '^\\./driver$': '<rootDir>/src/db/driver.node.ts',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};
