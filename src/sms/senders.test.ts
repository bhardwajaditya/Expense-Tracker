// src/sms/senders.test.ts
import { matchSender } from './senders';

test.each([
  ['HDFCBK', 'HDFC'],
  ['VK-HDFCBK', 'HDFC'],
  ['JD-HDFCBK', 'HDFC'],
  ['AD-HDFCBK-S', 'HDFC'],
  ['AxisBk', 'AXIS'],
  ['VK-AXISBK', 'AXIS'],
  ['Random123', null],
  ['SBIINB', null],
])('matchSender(%s) → %s', (input, expected) => {
  expect(matchSender(input)).toBe(expected);
});
