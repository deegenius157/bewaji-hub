import type { Product, ProductUnit, StockStatus } from '../types';

/**
 * Formats a numeric value in crisp Nigerian Naira (₦) with comma grouping.
 */
export function formatNGN(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₦${safe.toLocaleString('en-NG')}`;
}

/**
 * Compact NGN formatting for large KPI hero displays (e.g. ₦4.85M, ₦842K).
 */
export function formatCompactNGN(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}₦${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}₦${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 100_000) {
    return `${sign}₦${Math.round(abs / 1_000).toLocaleString('en-NG')}K`;
  }
  return formatNGN(amount);
}

/**
 * Splits total stock in pieces into { cartons, pieces }.
 */
export function splitStock(totalPieces: number, piecesPerCarton: number): {
  cartons: number;
  pieces: number;
} {
  const safePieces = Math.max(0, Math.floor(totalPieces));
  const ppc = Math.max(1, Math.floor(piecesPerCarton));
  return {
    cartons: Math.floor(safePieces / ppc),
    pieces: safePieces % ppc,
  };
}

/**
 * Returns short unit suffix (e.g., "ctn", "pk", "bag").
 */
export function getUnitShortLabel(unit: ProductUnit = 'carton'): string {
  if (unit === 'pack') return 'pk';
  if (unit === 'bag') return 'bag';
  return 'ctn';
}

/**
 * Returns capitalized singular/plural unit label (e.g. "Cartons", "Packs", "Bags").
 */
export function getUnitLabel(unit: ProductUnit = 'carton', count = 2): string {
  const plural = count === 1 ? unit : `${unit}s`;
  return plural.charAt(0).toUpperCase() + plural.slice(1);
}

/**
 * Formats stock in primary wholesale units only (cartons/packs/bags), e.g. "100 cartons", "50 packs", "11 bags".
 */
export function formatStockDisplay(
  totalPieces: number,
  piecesPerCarton: number,
  short = false,
  unit: ProductUnit = 'carton'
): string {
  const { cartons } = splitStock(totalPieces, piecesPerCarton);
  if (short) {
    if (unit === 'bag') return `${cartons} ${cartons === 1 ? 'bag' : 'bags'}`;
    if (unit === 'pack') return `${cartons} ${cartons === 1 ? 'pk' : 'pks'}`;
    return `${cartons} ctn`;
  }
  const unitLabel = cartons === 1 ? unit : `${unit}s`;
  return `${cartons} ${unitLabel}`;
}

/**
 * Calculates inventory valuation for a single product in ₦:
 * full cartons valued at carton_price + loose pieces valued at piece_price.
 */
export function getProductValuation(product: Product): number {
  const { cartons, pieces } = splitStock(
    product.current_stock_pieces,
    product.pieces_per_carton
  );
  return cartons * product.carton_price + pieces * product.piece_price;
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

/**
 * Determines stock health status based on current_stock_pieces and reorder_level_pieces.
 * Falls back to DEFAULT_LOW_STOCK_THRESHOLD when the threshold is null/undefined/NaN.
 */
export function getStockStatus(product: Product): StockStatus {
  const stock = Number(product.current_stock_pieces ?? 0);
  if (stock <= 0) return 'out_of_stock';
  const rawThreshold = product.reorder_level_pieces;
  const threshold =
    rawThreshold !== null &&
    rawThreshold !== undefined &&
    Number.isFinite(Number(rawThreshold)) &&
    Number(rawThreshold) > 0
      ? Number(rawThreshold)
      : DEFAULT_LOW_STOCK_THRESHOLD;
  if (stock <= threshold) return 'low_stock';
  return 'in_stock';
}

/**
 * Formats an ISO timestamp into a clean human-readable local date/time string.
 */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
