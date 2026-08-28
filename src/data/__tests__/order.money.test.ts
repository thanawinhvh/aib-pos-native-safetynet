/**
 * Characterization tests for src/data/order.ts — money math only.
 * These lock in CURRENT behaviour; do NOT change production code to match.
 */

import { DEFAULT_TAX_RATE, lineTotal, computeTotals } from '../order';
import type { OrderLine } from '../order';

// ─── helpers ────────────────────────────────────────────────────────────────

function line(unitPrice: number, qty: number): OrderLine {
  return { id: 'x', name: 'item', unitPrice, qty, modifiers: [] };
}

// ─── lineTotal ───────────────────────────────────────────────────────────────

describe('lineTotal', () => {
  test('basic: 100 × 2 = 200', () => {
    expect(lineTotal(100, 2)).toBe(200);
  });

  test('zero qty returns 0', () => {
    expect(lineTotal(99, 0)).toBe(0);
  });

  test('float 0.1 × 3 = 0.30 (toCents rounding prevents float drift)', () => {
    // Without toCents: 0.1*100*3/100 could float. toCents rounds 0.1→10 satang, so 10*3/100 = 0.30 exactly.
    expect(lineTotal(0.1, 3)).toBe(0.3);
  });

  test('negative qty (refund): 50 × -2 = -100', () => {
    expect(lineTotal(50, -2)).toBe(-100);
  });

  test('large value: 9999.99 × 100', () => {
    // toCents(9999.99) = Math.round(999999) = 999999; × 100 / 100 = 9999.99
    expect(lineTotal(9999.99, 100)).toBe(999999);
  });

  test('unit price with fractional satang: 10.005 × 1', () => {
    // toCents(10.005) = Math.round(1000.5) = 1001 satang → 10.01 baht
    // FINDING: sub-satang unit prices round UP at exactly .5 — 10.005 becomes 10.01
    expect(lineTotal(10.005, 1)).toBe(10.01);
  });
});

// ─── computeTotals — exclusive mode ─────────────────────────────────────────

describe('computeTotals (exclusive / tax-on-top)', () => {
  test('empty lines → all zeros', () => {
    expect(computeTotals([])).toEqual({ subtotal: 0, tax: 0, total: 0 });
  });

  test('zero tax rate: tax=0, total===subtotal', () => {
    const result = computeTotals([line(100, 1)], 0);
    expect(result).toEqual({ subtotal: 100, tax: 0, total: 100 });
  });

  test('default 7% rate: 100 × 1 → subtotal=100, tax=7, total=107', () => {
    const result = computeTotals([line(100, 1)]);
    expect(result.subtotal).toBe(100);
    expect(result.tax).toBe(7);
    expect(result.total).toBe(107);
  });

  test('default rate constant is 0.07', () => {
    expect(DEFAULT_TAX_RATE).toBe(0.07);
  });

  test('custom rate 10%: 200 baht → tax=20, total=220', () => {
    const result = computeTotals([line(200, 1)], 0.1);
    expect(result).toEqual({ subtotal: 200, tax: 20, total: 220 });
  });

  test('multiple lines: 50×2 + 30×3 = 190 baht subtotal at 7%', () => {
    const lines = [line(50, 2), line(30, 3)];
    const result = computeTotals(lines);
    expect(result.subtotal).toBe(190);
    expect(result.tax).toBe(13.3);     // Math.round(19000 * 0.07) = 1330 satang
    expect(result.total).toBe(203.3);
  });

  test('float precision case: 33.33 × 3 → subtotal=99.99, tax rounds correctly', () => {
    // toCents(33.33) = 3333; ×3 = 9999 satang subtotal
    // taxCents = Math.round(9999 * 0.07) = Math.round(699.93) = 700
    const result = computeTotals([line(33.33, 3)]);
    expect(result.subtotal).toBe(99.99);
    expect(result.tax).toBe(7);
    expect(result.total).toBe(106.99);
  });

  test('tax rounds at .5 satang boundary: subtotal that yields exactly 0.5 satang tax', () => {
    // Need lineTotalCents * 0.07 to end in .5 → e.g. 50/7*100 ≈ not integer, try:
    // lineTotalCents = 50 → 50*0.07 = 3.5 → Math.round(3.5) = 4 satang (rounds UP)
    // FINDING: JavaScript Math.round rounds 3.5 → 4 (rounds half to +∞, not "banker's rounding")
    const result = computeTotals([line(0.5, 1)], 0.07);
    // 50 satang subtotal; 50*0.07=3.5 → rounds to 4 satang
    expect(result.subtotal).toBe(0.5);
    expect(result.tax).toBe(0.04);
    expect(result.total).toBe(0.54);
  });

  test('large total: 1000 × 100 at 7%', () => {
    const result = computeTotals([line(1000, 100)]);
    expect(result.subtotal).toBe(100000);
    expect(result.tax).toBe(7000);
    expect(result.total).toBe(107000);
  });

  test('negative qty line (refund): 100 × -2 → negative subtotal', () => {
    // toCents(100) * -2 = -20000 satang; subtotal = -200, tax = Math.round(-20000*0.07) = -1400 satang = -14
    const result = computeTotals([line(100, -2)]);
    expect(result.subtotal).toBe(-200);
    expect(result.tax).toBe(-14);
    expect(result.total).toBe(-214);
  });

  test('exclusive mode invariant: subtotal + tax === total (exact)', () => {
    const lines = [line(123.45, 7), line(67.89, 3)];
    const { subtotal, tax, total } = computeTotals(lines);
    expect(subtotal + tax).toBe(total);
  });

  test('precision gotcha: 3 items at ฿10.005 each', () => {
    // toCents(10.005) = Math.round(1000.5) = 1001 satang each
    // lineTotalCents = 1001 * 3 = 3003 satang = 30.03 baht subtotal
    // FINDING: 10.005 rounds to 10.01 per item (not 10.00), so 3 × 10.005 = 30.03, not 30.015
    const result = computeTotals([line(10.005, 3)], 0);
    expect(result.subtotal).toBe(30.03);
    expect(result.tax).toBe(0);
    expect(result.total).toBe(30.03);
  });
});

// ─── computeTotals — inclusive mode ──────────────────────────────────────────

describe('computeTotals (inclusive / tax-already-in-price)', () => {
  test('basic back-out at 7%: 107 baht inclusive → subtotal=100, tax=7', () => {
    // lineTotalCents = 10700; subtotalCents = Math.round(10700/1.07) = Math.round(10000.0) = 10000
    // tax = (10700 - 10000) / 100 = 7.00
    // 107 / 1.07 is exactly 100 in floating point, so no rounding artefact here.
    const result = computeTotals([line(107, 1)], 0.07, true);
    expect(result.total).toBe(107);
    expect(result.subtotal).toBe(100);
    expect(result.tax).toBe(7);
  });

  test('inclusive invariant: subtotal + tax === total (exact)', () => {
    const lines = [line(214, 2), line(321, 1)];
    const { subtotal, tax, total } = computeTotals(lines, 0.07, true);
    expect(subtotal + tax).toBe(total);
  });

  test('inclusive custom rate 10%: 110 baht → subtotal=100, tax=10', () => {
    // lineTotalCents = 11000; subtotalCents = Math.round(11000/1.1) = Math.round(10000) = 10000
    const result = computeTotals([line(110, 1)], 0.1, true);
    expect(result.total).toBe(110);
    expect(result.subtotal).toBe(100);
    expect(result.tax).toBe(10);
  });

  test('inclusive zero rate: total === subtotal, tax === 0', () => {
    const result = computeTotals([line(500, 1)], 0, true);
    expect(result.total).toBe(500);
    expect(result.subtotal).toBe(500);
    expect(result.tax).toBe(0);
  });

  test('inclusive multi-line invariant: subtotal + tax === total', () => {
    const lines = [line(50, 3), line(75.5, 4), line(123.99, 2)];
    const { subtotal, tax, total } = computeTotals(lines, 0.07, true);
    expect(subtotal + tax).toBe(total);
  });

  test('inclusive reconstruction: total is always the raw sum of line prices', () => {
    // The inclusive mode must not add any extra — total === lineTotalCents/100
    const lines = [line(214, 1)];
    const result = computeTotals(lines, 0.07, true);
    expect(result.total).toBe(214);
  });

  test('inclusive negative qty: subtotal + tax === total invariant holds for refunds', () => {
    const lines = [line(107, -1)];
    const { subtotal, tax, total } = computeTotals(lines, 0.07, true);
    expect(subtotal + tax).toBe(total);
    expect(total).toBe(-107);
  });
});
