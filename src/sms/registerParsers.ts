// src/sms/registerParsers.ts
import { registerParser, _resetParsers } from './parse';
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

/** Reset the registered flag so registerAllParsers() will re-register after _resetParsers(). */
export function _resetRegistered(): void {
  registered = false;
}
