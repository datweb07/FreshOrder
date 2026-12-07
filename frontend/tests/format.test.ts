import { describe, expect, it } from 'vitest';
import { formatDateVN, formatDecimalVN, formatKg, formatVnd } from '../src/utils/format';

describe('Vietnamese currency & decimal formatters (UI Spec Section 8)', () => {
  it('formats VND currency with dot thousand separators and ₫ symbol', () => {
    expect(formatVnd(1_250_000)).toBe('1.250.000 ₫');
    expect(formatVnd(87_500)).toBe('87.500 ₫');
    expect(formatVnd(0)).toBe('0 ₫');
  });

  it('formats decimals and kg weights with Vietnamese comma separator', () => {
    expect(formatDecimalVN(3.5)).toBe('3,5');
    expect(formatDecimalVN(100)).toBe('100');
    expect(formatKg(3.5)).toBe('3,5 kg');
    expect(formatKg(45)).toBe('45 kg');
    expect(formatKg(0.25)).toBe('0,25 kg');
  });

  it('formats ISO dates as DD/MM/YYYY', () => {
    expect(formatDateVN('2026-12-08')).toBe('08/12/2026');
    expect(formatDateVN(null)).toBe('-');
  });
});
