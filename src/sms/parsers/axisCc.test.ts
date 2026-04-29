// src/sms/parsers/axisCc.test.ts
import real from './__fixtures__/real/axisCc.json';
import { axisCc } from './axisCc';

describe('axisCc parser', () => {
  for (const f of real) {
    test(f.name, () => {
      expect(axisCc(f.body, '2026-04-26T10:00:00.000Z')).toEqual(f.expected);
    });
  }
});
