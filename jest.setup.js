// Silence noisy logs during tests; allow process.env.DEBUG=1 to override.
if (!process.env.DEBUG) {
  global.console = { ...console, log: () => {}, info: () => {} };
}
