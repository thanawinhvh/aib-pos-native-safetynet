export type OrderLine = {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
  modifiers: string[];
};

export const TAX_RATE = 0.085;

function toCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function lineTotal(unitPrice: number, qty: number): number {
  return (toCents(unitPrice) * qty) / 100;
}

export function computeTotals(lines: OrderLine[]): {
  subtotal: number;
  tax: number;
  total: number;
} {
  const subtotalCents = lines.reduce((sum, line) => sum + toCents(line.unitPrice) * line.qty, 0);
  const taxCents = Math.round(subtotalCents * TAX_RATE);
  const totalCents = subtotalCents + taxCents;

  return {
    subtotal: subtotalCents / 100,
    tax: taxCents / 100,
    total: totalCents / 100,
  };
}
