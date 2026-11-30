// PB-36: stock status for a part. quantityOnHand null/undefined = not tracked.
export const isTracked = (part) => typeof part?.quantityOnHand === 'number';

export function stockStatus(part) {
  if (!isTracked(part)) return { label: 'Not tracked', tone: 'gray', key: 'untracked' };
  if (part.quantityOnHand <= 0) return { label: 'Out of stock', tone: 'red', key: 'out' };
  if (typeof part.reorderLevel === 'number' && part.quantityOnHand <= part.reorderLevel) return { label: 'Low stock', tone: 'amber', key: 'low' };
  return { label: 'In stock', tone: 'green', key: 'in' };
}

export const fmtQty = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));
