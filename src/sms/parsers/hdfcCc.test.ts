// src/sms/parsers/hdfcCc.test.ts
import synthetic from './__fixtures__/hdfcCc.json';
import real from './__fixtures__/real/hdfcCc.json';
import { hdfcCc } from './hdfcCc';

const fixtures = [...synthetic, ...real];

describe('hdfcCc parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      expect(hdfcCc(f.body, '2026-04-26T10:00:00.000Z')).toEqual(f.expected);
    });
  }
});
