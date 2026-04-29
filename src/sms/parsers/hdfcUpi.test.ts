// src/sms/parsers/hdfcUpi.test.ts
import synthetic from './__fixtures__/hdfcUpi.json';
import real from './__fixtures__/real/hdfcUpi.json';
import { hdfcUpi } from './hdfcUpi';

const fixtures = [...synthetic, ...real];

describe('hdfcUpi parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      expect(hdfcUpi(f.body, '2026-04-26T10:00:00.000Z')).toEqual(f.expected);
    });
  }
});
