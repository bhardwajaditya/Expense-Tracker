import { parseAmountString, paiseToDisplay, rupeesToPaise } from './money';

describe('parseAmountString', () => {
  test.each([
    ['Rs.450.00', 45000],
    ['Rs. 1,250.00', 125000],
    ['INR 99', 9900],
    ['₹1,23,456.78', 12345678],
    ['0.50', 50],
    ['1000', 100000],
  ])('parses %s → %i paise', (input, expected) => {
    expect(parseAmountString(input)).toBe(expected);
  });

  test('returns null on garbage', () => {
    expect(parseAmountString('not a number')).toBeNull();
    expect(parseAmountString('')).toBeNull();
  });
});

describe('rupeesToPaise', () => {
  test('handles whole rupees', () => { expect(rupeesToPaise(100)).toBe(10000); });
  test('handles fractional rupees', () => { expect(rupeesToPaise(1.5)).toBe(150); });
  test('rounds to nearest paise', () => { expect(rupeesToPaise(1.005)).toBe(101); });
});

describe('paiseToDisplay', () => {
  test('formats whole', () => { expect(paiseToDisplay(10000)).toBe('₹100.00'); });
  test('formats with grouping', () => { expect(paiseToDisplay(12345678)).toBe('₹1,23,456.78'); });
  test('handles zero', () => { expect(paiseToDisplay(0)).toBe('₹0.00'); });
});
