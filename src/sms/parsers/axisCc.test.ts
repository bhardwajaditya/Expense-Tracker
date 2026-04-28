// src/sms/parsers/axisCc.test.ts
import fixtures from './__fixtures__/axisCc.json';
import { axisCc } from './axisCc';

describe('axisCc parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      expect(axisCc(f.body, '2026-04-26T10:00:00.000Z')).toEqual(f.expected);
    });
  }
});
