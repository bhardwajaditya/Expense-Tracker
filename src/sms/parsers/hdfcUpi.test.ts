// src/sms/parsers/hdfcUpi.test.ts
import fixtures from './__fixtures__/hdfcUpi.json';
import { hdfcUpi } from './hdfcUpi';

describe('hdfcUpi parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      const got = hdfcUpi(f.body, '2026-04-26T10:00:00.000Z');
      expect(got).toEqual(f.expected);
    });
  }
});
