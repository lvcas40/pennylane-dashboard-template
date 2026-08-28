import { describe, it, expect } from "vitest";
import { estimateIS, computeBilan, type BilanSource } from "./bilan";

describe("estimateIS", () => {
  it("0 si bénéfice nul ou négatif", () => {
    expect(estimateIS(0, true)).toBe(0);
    expect(estimateIS(-500, true)).toBe(0);
  });
  it("barème SAS : 15 % jusqu'à 42 500, 25 % au-delà", () => {
    expect(estimateIS(42500, true)).toBeCloseTo(6375, 2);
    expect(estimateIS(50000, true)).toBeCloseTo(6375 + 1875, 2); // 8250
  });
  it("taux plein 25 % si abattement non applicable", () => {
    expect(estimateIS(50000, false)).toBeCloseTo(12500, 2);
  });
});

describe("computeBilan", () => {
  const ref = new Date(Date.UTC(2026, 1, 15)); // référence = 2026-01
  const src: BilanSource = {
    invoices: [
      { channel: "invoice", month: "2026-01", customerId: 1, totals: { total: 1000 } } as never,
    ],
    supplierInvoices: [
      { month: "2026-01", category: "variable", amountHT: 200, museum: false, supplierName: "x", remainingTTC: 50 } as never,
      { month: "2026-01", category: "fixed", amountHT: 100, museum: false, supplierName: "y", remainingTTC: 0 } as never,
    ],
    config: { salaries: {}, loans: [], isReducedRate: true } as never,
    machineCogs: {},
    comptantTotal: 0,
    cash: { consolidatedBalance: 5000 },
  };

  it("EBITDA = CA − variable − fixe ; IS barème ; net", () => {
    const r = computeBilan(src, ref);
    expect(r.months.length).toBe(1);
    const m = r.months[0];
    expect(m.ca).toBe(1000);
    expect(m.ebitda).toBeCloseTo(700, 3); // 1000 - 200 - 100
    expect(m.resultBeforeTax).toBeCloseTo(700, 3);
    expect(m.isTax).toBeCloseTo(105, 3); // 700 × 15 %
    expect(m.resultNet).toBeCloseTo(595, 3);
  });

  it("BFR = encours clients − encours fournisseurs ; trésorerie", () => {
    const r = computeBilan(src, ref);
    expect(r.bfr.payables).toBeCloseTo(50, 3);
    expect(r.bfr.value).toBeCloseTo(-50, 3); // 0 client − 50 fournisseur
    expect(r.cash).toBe(5000);
  });
});
