import { describe, expect, it } from "vitest";
import { computeProfitability } from "./profitability";
import type { AppConfig, Invoice, SupplierInvoice } from "./types";

const REF = new Date(Date.UTC(2026, 7, 15)); // mois de réf = juillet 2026

function inv(month: string, location: number, cafe: number, oneoff: number): Invoice {
  const total = location + cafe + oneoff;
  return {
    id: Math.random(),
    customerId: 1,
    customerName: "A",
    date: `${month}-01`,
    month,
    day: 1,
    amountTTC: total,
    amountHT: total,
    currency: "EUR",
    label: "",
    status: "paid",
    totals: { entretien: 0, location, cafe, oneoff, nayax: 0, musee: 0, total },
    channel: "invoice",
  };
}
function sup(month: string, amountHT: number, category: SupplierInvoice["category"]): SupplierInvoice {
  return {
    id: Math.random(),
    supplierId: 1,
    supplierName: "X",
    date: `${month}-05`,
    month,
    amountTTC: amountHT,
    amountHT,
    remainingTTC: 0,
    remainingHT: 0,
    deadline: null,
    paid: true,
    category,
    label: "",
  };
}

describe("computeProfitability — EBITDA, point mort, star", () => {
  const invoices = [
    inv("2026-05", 1000, 1000, 0),
    inv("2026-06", 1000, 1000, 0),
    inv("2026-07", 1000, 1000, 500),
  ];
  const suppliers = [sup("2026-07", 400, "variable"), sup("2026-07", 600, "fixed"), sup("2026-06", 6000, "capex")];
  const config: AppConfig = { salaries: { "2026-07": 1500 }, loans: [{ name: "L", monthly: 300, remainingCapital: 10000, endDate: "2029-06" }] };
  const p = computeProfitability(invoices, suppliers, config, REF);

  it("EBITDA = CA - variables - fixes - salaire", () => {
    expect(p.caHT).toBe(2500); // 1000+1000+500
    expect(p.ebitda).toBe(2500 - 400 - 600 - 1500); // 0
  });
  it("amortissements + résultat d'exploitation", () => {
    expect(p.amortization).toBeCloseTo(100, 5); // 6000/60
    expect(p.operatingResult).toBeCloseTo(p.ebitda - 100, 5);
  });
  it("point mort = fixes + salaire + échéances", () => {
    expect(p.breakEven).toBe(600 + 1500 + 300); // 2400
  });
  it("couverture star = récurrent moyen 3 mois / point mort", () => {
    expect(p.recurringAvg3m).toBeCloseTo(2000, 5); // (2000+2000+2000)/3
    expect(Math.round(p.coveragePct!)).toBe(Math.round((2000 / 2400) * 100)); // 83 %
  });
});
