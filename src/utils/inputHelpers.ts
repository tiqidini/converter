/**
 * Pure utilities for ergonomic numeric entry & stepping without IEEE-754 noise.
 */

export function parseLocaleNumber(raw: string): number {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (normalized === '' || normalized === '-' || normalized === '+' || normalized === '.') {
    return Number.NaN;
  }
  return Number(normalized);
}

export function stepNumericString(
  raw: string,
  delta: number,
  options?: { min?: number; max?: number; precision?: number }
): string {
  const current = parseLocaleNumber(raw);
  const base = Number.isFinite(current) ? current : 0;
  let next = base + delta;
  if (options?.min !== undefined) next = Math.max(options.min, next);
  if (options?.max !== undefined) next = Math.min(options.max, next);
  const precision = options?.precision ?? 4;
  const rounded = Number(next.toFixed(precision));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function toggleNumericSign(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '0' || trimmed === '0.0' || trimmed === '0,0') {
    return '-';
  }
  if (trimmed.startsWith('-')) {
    return trimmed.slice(1);
  }
  if (trimmed.startsWith('+')) {
    return `-${trimmed.slice(1)}`;
  }
  return `-${trimmed}`;
}
