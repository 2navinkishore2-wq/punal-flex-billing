import { describe, expect, it } from 'vitest';
import { sanitizeForStore } from './sanitize';

/** Every path where an `undefined` would (still) be present. */
function undefinedPaths(value: unknown, path = 'root'): string[] {
  if (value === undefined) return [path];
  if (Array.isArray(value)) return value.flatMap((v, i) => undefinedPaths(v, `${path}[${i}]`));
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => undefinedPaths(v, `${path}.${k}`));
  }
  return [];
}

class Opaque {
  readonly tag = 'timestamp-like';
}

describe('sanitizeForStore — Firestore "Unsupported field value: undefined"', () => {
  it('removes undefined at the top level', () => {
    const out = sanitizeForStore({ note: undefined, name: 'Ramesh' });
    expect(out).toEqual({ name: 'Ramesh' });
    expect('note' in out).toBe(false);
  });

  it('removes undefined nested inside arrays (the invoice items bug)', () => {
    const out = sanitizeForStore({
      items: [
        { key: 'k1', label: 'Flex', designName: undefined, width: undefined, note: undefined },
        { key: 'k2', label: 'Frame', designName: 'Deepavali', frameSize: '12x18' }
      ]
    });
    expect(undefinedPaths(out)).toEqual([]);
    expect(out.items[0]).toEqual({ key: 'k1', label: 'Flex' });
    // Valid values survive untouched.
    expect(out.items[1]).toEqual({ key: 'k2', label: 'Frame', designName: 'Deepavali', frameSize: '12x18' });
  });

  it('keeps valid falsy values and null', () => {
    const out = sanitizeForStore({ zero: 0, empty: '', no: false, none: null, negative: -250 });
    expect(out).toEqual({ zero: 0, empty: '', no: false, none: null, negative: -250 });
  });

  it('drops NaN / Infinity (also rejected by Firestore)', () => {
    expect(sanitizeForStore({ a: NaN, b: Infinity, c: 1.5 })).toEqual({ c: 1.5 });
  });

  it('drops undefined entries from arrays without shifting values', () => {
    expect(sanitizeForStore({ list: [1, undefined, 2] }).list).toEqual([1, 2]);
  });

  it('passes class instances (Timestamp / FieldValue / Date) through by reference', () => {
    const opaque = new Opaque();
    const when = new Date(0);
    const out = sanitizeForStore({ opaque, when });
    expect(out.opaque).toBe(opaque);
    expect(out.when).toBe(when);
  });

  it('does not mutate the input document', () => {
    const input = { items: [{ key: 'k1', designName: undefined }], note: undefined };
    sanitizeForStore(input);
    expect('note' in input).toBe(true);
    expect('designName' in input.items[0]).toBe(true);
  });

  it('handles deeply nested optional customer snapshots', () => {
    const out = sanitizeForStore({
      customerId: 'c1',
      customer: { name: 'Ramesh', phone: '', address: undefined, extra: { email: undefined, notes: 'x' } }
    });
    expect(undefinedPaths(out)).toEqual([]);
    expect(out.customer).toEqual({ name: 'Ramesh', phone: '', extra: { notes: 'x' } });
  });
});
