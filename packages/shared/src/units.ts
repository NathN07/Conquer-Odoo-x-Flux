import type { AreaUnit } from './constants.js';

/**
 * Converts an area value from bigha or acres to canonical acres, rounded to 3 decimal places.
 * Districts have different bigha sizes (e.g. Indore/Malwa default 0.625 acres/bigha).
 */
export function convertToAcres(
  value: number,
  unit: AreaUnit,
  bighaToAcreFactor: number,
): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Area value must be a positive finite number');
  }
  if (!Number.isFinite(bighaToAcreFactor) || bighaToAcreFactor <= 0) {
    throw new Error('District bigha-to-acre conversion factor must be positive');
  }
  const rawAcres = unit === 'acre' ? value : value * bighaToAcreFactor;
  return Math.round(rawAcres * 1000) / 1000;
}

export function acresToBigha(acres: number, bighaToAcreFactor: number): number {
  if (!Number.isFinite(acres) || acres < 0) {
    throw new Error('Acres must be non-negative');
  }
  if (!Number.isFinite(bighaToAcreFactor) || bighaToAcreFactor <= 0) {
    throw new Error('District bigha-to-acre conversion factor must be positive');
  }
  return Math.round((acres / bighaToAcreFactor) * 100) / 100;
}
