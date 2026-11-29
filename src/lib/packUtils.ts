import type { Product } from './types';

export interface PackInfo {
  packSize: number;
  packLabel: string;
}

export function getPackInfo(product?: Product | null): PackInfo | null {
  if (!product) return null;
  if (product.category === 'produit_fini' && product.bottles_per_pack) {
    return { packSize: product.bottles_per_pack, packLabel: 'pack' };
  }
  if (
    (product.category === 'matiere_premiere' ||
      product.category === 'emballage' ||
      product.category === 'piece_rechange') &&
    product.units_per_packaging &&
    product.packaging_label
  ) {
    return { packSize: product.units_per_packaging, packLabel: product.packaging_label };
  }
  return null;
}

export function unitsToPacks(units: number, product?: Product | null): string {
  const pi = getPackInfo(product);
  if (!pi) return `${units}`;
  const full = Math.floor(units / pi.packSize);
  const rem = units % pi.packSize;
  const parts: string[] = [];
  if (full > 0) parts.push(`${full} ${pi.packLabel}${full > 1 ? 's' : ''}`);
  if (rem > 0) parts.push(`${rem} u.`);
  return parts.length ? parts.join(' + ') : '0';
}

export function packsToUnits(packs: number, product?: Product | null): number {
  const pi = getPackInfo(product);
  if (!pi) return packs;
  return packs * pi.packSize;
}

export function formatUnitsAsPacks(units: number, product?: Product | null): string {
  return unitsToPacks(units, product);
}

export function packLabelFor(product?: Product | null): string {
  const pi = getPackInfo(product);
  return pi ? pi.packLabel : 'u.';
}
