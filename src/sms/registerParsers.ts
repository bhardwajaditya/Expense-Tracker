// src/sms/registerParsers.ts
import { registerParser } from './parse';
import { hdfcUpi } from './parsers/hdfcUpi';
import { hdfcCc } from './parsers/hdfcCc';
import { axisCc } from './parsers/axisCc';

let registered = false;

export function registerAllParsers(): void {
  if (registered) return;
  registerParser('HDFC', hdfcUpi);
  registerParser('HDFC', hdfcCc);
  registerParser('AXIS', axisCc);
  registered = true;
}
