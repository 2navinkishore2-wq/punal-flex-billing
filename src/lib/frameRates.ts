import type { DataService } from '../services/data';

/**
 * The REAL Punal Photo Frame price list (supplied by the shop owner — the
 * Punal Flex Frame Rate / Price List). Sizes are photo sizes in inches; each
 * column is a frame-width/thickness option with a FIXED price per frame.
 * `null` means that thickness is NOT offered for that size — nothing is
 * invented and no missing price is converted to 0.
 */
export interface FramePriceSeed {
  size: string;
  beading: number | null;
  oneInch: number | null;
  onePointFiveInch: number | null;
  twoInch: number | null;
}

export const PUNAL_PHOTO_FRAME_PRICES: FramePriceSeed[] = [
  { size: '8x6', beading: 200, oneInch: 250, onePointFiveInch: null, twoInch: null },
  { size: '10x8', beading: 300, oneInch: 400, onePointFiveInch: null, twoInch: null },
  { size: '12x8', beading: 480, oneInch: 600, onePointFiveInch: null, twoInch: null },
  { size: '12x10', beading: 550, oneInch: 650, onePointFiveInch: null, twoInch: null },
  { size: '15x10', beading: 700, oneInch: 800, onePointFiveInch: null, twoInch: null },
  { size: '12x15', beading: 750, oneInch: 900, onePointFiveInch: null, twoInch: 1100 },
  { size: '12x18', beading: 900, oneInch: 1300, onePointFiveInch: null, twoInch: 1600 },
  { size: '12x24', beading: 1300, oneInch: 1800, onePointFiveInch: null, twoInch: 2200 },
  { size: '12x30', beading: 1600, oneInch: 2100, onePointFiveInch: null, twoInch: 2500 },
  { size: '12x36', beading: 1800, oneInch: 2500, onePointFiveInch: null, twoInch: 2900 },
  { size: '16x20', beading: 1600, oneInch: 2000, onePointFiveInch: null, twoInch: 2400 },
  { size: '16x24', beading: 2000, oneInch: 2600, onePointFiveInch: null, twoInch: 3000 },
  { size: '18x24', beading: 2100, oneInch: 2800, onePointFiveInch: null, twoInch: 3200 },
  { size: '20x24', beading: 2350, oneInch: 3000, onePointFiveInch: null, twoInch: 3400 },
  { size: '20x30', beading: 2500, oneInch: 3700, onePointFiveInch: null, twoInch: 4100 },
  { size: '36x24', beading: 3000, oneInch: 4350, onePointFiveInch: null, twoInch: 4750 },
  { size: '30x40', beading: 4500, oneInch: 6000, onePointFiveInch: null, twoInch: 6500 },
  { size: '36x40', beading: 4900, oneInch: 7200, onePointFiveInch: null, twoInch: 8100 },
  { size: '36x48', beading: 5300, oneInch: 8650, onePointFiveInch: null, twoInch: 9300 }
];

/** Old (pre size-table) flat row: had `rate`/`minSize` and no `size` key. */
function isOldShape(doc: Record<string, unknown>): boolean {
  return !('size' in doc) && ('rate' in doc || 'minSize' in doc || 'rateType' in doc);
}

/**
 * Ensures the user-scoped frameRates collection holds the canonical size
 * table. Rules:
 *  - empty collection            -> seed the full reference table
 *  - old flat-row shape present  -> replace with the size table (migration)
 *  - already the size table      -> leave untouched (user edits preserved)
 * Best-effort; returns rows added (0 when already populated or failed).
 */
export async function seedFramePricesIfEmpty(svc: DataService): Promise<number> {
  try {
    const existing = await svc.query<Record<string, unknown> & { id: string }>('frameRates');
    const hasOld = existing.some(isOldShape);
    if (existing.length > 0 && !hasOld) return 0;
    if (hasOld) {
      // Migrate: the old 68 flat rows become the 19-row size table.
      for (const doc of existing) await svc.delete('frameRates', doc.id);
    }
    let added = 0;
    for (const p of PUNAL_PHOTO_FRAME_PRICES) {
      await svc.add('frameRates', {
        size: p.size,
        beading: p.beading,
        oneInch: p.oneInch,
        onePointFiveInch: p.onePointFiveInch,
        twoInch: p.twoInch,
        active: true
      });
      added += 1;
    }
    return added;
  } catch {
    return 0;
  }
}
