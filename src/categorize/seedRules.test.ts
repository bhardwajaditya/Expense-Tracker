// src/categorize/seedRules.test.ts
import { matchSeedRule } from './seedRules';

test.each([
  ['zomato', 'Food'],
  ['swiggyinstamart', 'Groceries'],  // instamart wins over swiggy
  ['uberindia', 'Transport'],
  ['amazonpay', 'Shopping'],
  ['airteldth', 'Bills & Utilities'],
  ['netflix', 'Entertainment'],
  ['pharmeasy', 'Health'],
  ['makemytrip', 'Travel'],
  ['unknownmerchant', null],
])('matchSeedRule(%s) → %s', (merchantNorm, expected) => {
  expect(matchSeedRule(merchantNorm)).toBe(expected);
});
