module.exports = {
  preset: 'jest-expo',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: {
    // Substitute the device driver with the Node driver in tests
    '^@/db/driver$': '<rootDir>/src/db/driver.node.ts',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};
