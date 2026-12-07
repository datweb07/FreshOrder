import { describe, expect, it } from 'vitest';
import {
  buildVietQrUrl,
  calculateLineTotal,
  calculateLineWeightKg,
  calculateOrderTotals,
  canTransitionOrderStatus,
  escapeCsvCell,
  extractOrderCodeFromTransferText,
  formatVietQrAddInfo,
} from '../src/utils/calculations';

describe('calculations (FR-03, FR-06, FR-08, FR-10, AT-02, AT-04)', () => {
  it('AT-02: calculates 3.5 kg Cai ngot @ 25,000 VND/kg = 87,500 VND exact', () => {
    expect(calculateLineTotal(3.5, 25_000)).toBe(87_500);
    expect(calculateLineWeightKg(3.5, 1)).toBe(3.5);
  });

  it('avoids IEEE-754 floating-point drift on tricky decimals', () => {
    expect(calculateLineTotal(0.3, 10_000)).toBe(3_000);
    expect(calculateLineTotal(1.15, 20_000)).toBe(23_000);
    expect(calculateLineTotal(2.75, 35_000)).toBe(96_250);
    expect(calculateLineWeightKg(3, 0.2)).toBe(0.6);
    expect(calculateLineWeightKg(7, 0.3)).toBe(2.1);
  });

  it('FR-03: computes exact total amount and truck weight kg across kg, bo, khay, thung', () => {
    // Matches seeded FO-1002 (5 items, total 45 kg)
    const totals = calculateOrderTotals([
      { quantity: 10, unitPrice: 24_000, weightKgPerUnit: 1.0 }, // 10 kg
      { quantity: 10, unitPrice: 25_000, weightKgPerUnit: 1.0 }, // 10 kg
      { quantity: 10, unitPrice: 26_000, weightKgPerUnit: 1.0 }, // 10 kg
      { quantity: 1, unitPrice: 320_000, weightKgPerUnit: 10.0 }, // 1 thung = 10 kg
      { quantity: 5, unitPrice: 85_000, weightKgPerUnit: 1.0 }, // 5 kg
    ]);

    expect(totals.totalWeightKg).toBe(45);
    expect(totals.totalAmount).toBe(1_495_000);

    // Mixed non-kg units (bo 0.5kg, khay 0.2kg, thung 10kg)
    const mixed = calculateOrderTotals([
      { quantity: 3, unitPrice: 22_000, weightKgPerUnit: 0.5 }, // 1.5 kg, 66,000
      { quantity: 5, unitPrice: 18_000, weightKgPerUnit: 0.2 }, // 1.0 kg, 90,000
      { quantity: 2, unitPrice: 320_000, weightKgPerUnit: 10.0 }, // 20.0 kg, 640,000
    ]);
    expect(mixed.totalWeightKg).toBe(22.5);
    expect(mixed.totalAmount).toBe(796_000);
  });

  it('FR-08: enforces valid order status transition matrix', () => {
    expect(canTransitionOrderStatus('pending', 'confirmed')).toBe(true);
    expect(canTransitionOrderStatus('pending', 'cancelled')).toBe(true);
    expect(canTransitionOrderStatus('confirmed', 'delivering')).toBe(true);
    expect(canTransitionOrderStatus('confirmed', 'cancelled')).toBe(true);
    expect(canTransitionOrderStatus('delivering', 'delivered')).toBe(true);
    expect(canTransitionOrderStatus('delivering', 'cancelled')).toBe(true);

    // Disallowed jumps & reverse transitions
    expect(canTransitionOrderStatus('pending', 'delivered')).toBe(false);
    expect(canTransitionOrderStatus('pending', 'delivering')).toBe(false);
    expect(canTransitionOrderStatus('confirmed', 'pending')).toBe(false);
    expect(canTransitionOrderStatus('delivered', 'cancelled')).toBe(false);
    expect(canTransitionOrderStatus('cancelled', 'confirmed')).toBe(false);
  });

  it('AT-04: generates dynamic VietQR URL with exact amount and FO1005 addInfo', () => {
    expect(formatVietQrAddInfo('FO-1005')).toBe('FO1005');

    const result = buildVietQrUrl({
      bankId: 'MB',
      accountNo: '0123456789',
      accountName: 'FRESHORDER DEPOT',
      amount: 1_250_000,
      orderCode: 'FO-1005',
    });

    expect(result.addInfo).toBe('FO1005');
    expect(result.qrUrl).toContain('https://img.vietqr.io/image/MB-0123456789-compact2.png?');
    expect(result.qrUrl).toContain('amount=1250000');
    expect(result.qrUrl).toContain('addInfo=FO1005');
    expect(result.qrUrl).toContain('accountName=FRESHORDER+DEPOT');
  });

  it('FR-06: extracts normalized FO-xxxx order code from SePay transfer memos', () => {
    expect(extractOrderCodeFromTransferText('FO1005')).toBe('FO-1005');
    expect(extractOrderCodeFromTransferText(null, 'MBVCB CHUYEN KHOAN fo-1005 TP HCM')).toBe(
      'FO-1005',
    );
    expect(extractOrderCodeFromTransferText(undefined, '', 'Thanh toan don FO1024')).toBe(
      'FO-1024',
    );
    expect(extractOrderCodeFromTransferText('Chuyen tien sinh hoat khong ma')).toBeNull();
  });

  it('FR-10: escapes CSV cells and neutralizes formula injection', () => {
    expect(escapeCsvCell('Nhà hàng A')).toBe('Nhà hàng A');
    expect(escapeCsvCell('Quận 1, TP.HCM')).toBe('"Quận 1, TP.HCM"');
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('+100')).toBe("'+100");
    expect(escapeCsvCell(null)).toBe('');
  });
});
