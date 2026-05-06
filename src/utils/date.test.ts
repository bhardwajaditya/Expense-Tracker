import { parseSmsDate, istCalendarDay, nowIso, parseIstDateTime } from './date';

describe('parseSmsDate', () => {
  test('parses DD-MM-YY', () => {
    expect(parseSmsDate('26-04-26')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses DD/MM/YY', () => {
    expect(parseSmsDate('26/04/26')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses DD-MM-YYYY', () => {
    expect(parseSmsDate('26-04-2026')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses DD-MMM-YY', () => {
    expect(parseSmsDate('26-Apr-26')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses YYYY-MM-DD', () => {
    expect(parseSmsDate('2026-04-29')).toBe('2026-04-29T00:00:00.000Z');
  });
  test('returns null on unparseable', () => {
    expect(parseSmsDate('not a date')).toBeNull();
  });
});

describe('parseIstDateTime', () => {
  test('parses YYYY-MM-DD:HH:MM:SS as IST', () => {
    // 2026-04-29 10:07:30 IST = 2026-04-29 04:37:30 UTC
    expect(parseIstDateTime('2026-04-29:10:07:30')).toBe('2026-04-29T04:37:30.000Z');
  });
  test('parses DD-MM-YY HH:MM:SS as IST', () => {
    // 28-02-26 18:20:32 IST = 2026-02-28 12:50:32 UTC
    expect(parseIstDateTime('28-02-26 18:20:32')).toBe('2026-02-28T12:50:32.000Z');
  });
  test('parses DD/MM/YY HH:MM:SS as IST', () => {
    expect(parseIstDateTime('28/02/26 18:20:32')).toBe('2026-02-28T12:50:32.000Z');
  });
  test('returns null on unparseable', () => {
    expect(parseIstDateTime('not a datetime')).toBeNull();
    expect(parseIstDateTime('28-02-26')).toBeNull();  // date only — use parseSmsDate for that
  });
});

describe('istCalendarDay', () => {
  test('returns YYYY-MM-DD in IST', () => {
    // 2026-04-26T20:00:00Z = 2026-04-27T01:30 IST → '2026-04-27'
    expect(istCalendarDay('2026-04-26T20:00:00.000Z')).toBe('2026-04-27');
  });
  test('handles UTC midnight', () => {
    // 2026-04-26T00:00:00Z = 2026-04-26T05:30 IST → '2026-04-26'
    expect(istCalendarDay('2026-04-26T00:00:00.000Z')).toBe('2026-04-26');
  });
});
