// src/sms/parsers/hdfcCc.test.ts
import fixtures from './__fixtures__/hdfcCc.json';
import { hdfcCc } from './hdfcCc';

describe('hdfcCc parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      const got = hdfcCc(f.body, '2026-04-26T10:00:00.000Z');
      expect(got).toEqual(f.expected);
    });
  }
});
