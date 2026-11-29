/**
 * Firestore-safe document sanitizer.
 *
 * The Firestore SDK rejects a write that contains `undefined` ANYWHERE in the
 * document — including nested values inside an array — with:
 *
 *   Function setDoc() called with invalid data. Unsupported field value: undefined
 *
 * Optional UI fields (a blank Flex/Party/Design Name, an empty note, a missing
 * frame size or width) are naturally `undefined` when empty, so building a
 * document straight from form state fails the whole save. Cleaning happens
 * here, at the single boundary both backends share, so every collection
 * (invoices, customers, payments, ledger, settings, expenses) is protected
 * without each caller having to remember.
 *
 * Valid values are preserved exactly: strings (including ''), numbers (0,
 * negatives), booleans, null and timestamps. Class instances — Firestore
 * Timestamp/FieldValue, Date, GeoPoint — are passed through by reference
 * because rebuilding them would destroy their semantics.
 */

/** Marker for "this value must not exist in the document". */
const DROP = Symbol('punal:drop');

function clean(value: unknown): unknown | typeof DROP {
  if (value === undefined) return DROP;
  if (value === null) return null;

  const kind = typeof value;
  if (kind === 'number') return Number.isFinite(value as number) ? value : DROP;
  if (kind === 'string' || kind === 'boolean') return value;
  if (kind === 'function' || kind === 'symbol' || kind === 'bigint') return DROP;

  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const entry of value) {
      const cleaned = clean(entry);
      if (cleaned !== DROP) out.push(cleaned);
    }
    return out;
  }

  const proto = Object.getPrototypeOf(value as object);
  // Only recurse into plain objects / object literals. Anything with a custom
  // prototype (Timestamp, FieldValue, Date…) is opaque and kept as-is.
  if (proto !== Object.prototype && proto !== null) return value;

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const cleaned = clean(entry);
    if (cleaned !== DROP) out[key] = cleaned;
  }
  return out;
}

/**
 * Return a deep copy of `value` with every unsupported entry removed.
 * Primitives at the root are returned unchanged (except undefined → undefined).
 */
export function sanitizeForStore<T>(value: T): T {
  const cleaned = clean(value);
  return (cleaned === DROP ? undefined : cleaned) as T;
}
