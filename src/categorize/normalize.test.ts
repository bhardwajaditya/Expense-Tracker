// src/categorize/normalize.test.ts
import { normalizeMerchant } from './normalize';

test.each([
  ['ZOMATO', 'zomato'],
  ['BLINKIT-BANGALORE', 'blinkitbangalore'],
  ['Swiggy Instamart', 'swiggyinstamart'],
  ['  zomato  ', 'zomato'],
  ['UPI/AMAZON/REF123', 'upiamazonref123'],
])('normalizeMerchant(%s) → %s', (input, expected) => {
  expect(normalizeMerchant(input)).toBe(expected);
});
