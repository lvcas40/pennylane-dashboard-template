import { describe, expect, it } from "vitest";
import { computeCredit, computeForecast90 } from "./cashflow";
import type { AppConfig, Invoice, SupplierInvoice } from "./types";

describe("computeCredit — DSCR et seuils", () => {
  const cfg: AppConfig = {
    salaries: {},
    loans: [{ name: "A", monthly: 1000, remainingCapital: 50000, endDate: "2029-06" }],
  };
  it("DSCR = EBITDA moyen 3 mois / échéances", () => {
    expect(computeCredit(cfg, 2000).dscr).toBe(2);
    expect(computeCredit(cfg, 2000).dscrLevel).toBe("green");
    expect(computeCredit(cfg, 1200).dscrLevel).toBe("orange");
    expect(computeCredit(cfg, 800).dscrLevel).toBe("red");
  });
  it("sans emprunt : DSCR indéfini", () => {
    expect(computeCredit({ salaries: {}, loans: [] }, 2000).dscr).toBeNull();
  });
});

describe("computeForecast90 — prévisionnel 90 jours", () => {
  const REF = new Date(Date.UTC(2026, 7, 6)); // 6 août 2026
  const invoices: Invoice[] = [
    {
      id: 1,
      customerId: 1,
      customerName: "A",
      date: "2026-07-01",
      month: "2026-07",
      day: 1,
      amountTTC: 1200,
      amountHT: 1000,
      currency: "EUR",
      label: "",
      status: "late",
      totals: { entretien: 0, location: 0, cafe: 1000, oneoff: 0, nayax: 0, musee: 0, total: 1000 },
      channel: "invoice",
      remainingTTC: 1200,
      remainingHT: 1000,
      deadline: "2026-08-10",
    },
  ];
  const suppliers: SupplierInvoice[] = [
    {
      id: 1,
      supplierId: 1,
      supplierName: "X",
      date: "2026-07-20",
      month: "2026-07",
      amountTTC: 600,
      amountHT: 500,
      remainingTTC: 600,
      remainingHT: 500,
      deadline: "2026-08-12",
      paid: false,
      category: "variable",
      label: "",
    },
  ];
  const cfg: AppConfig = { salaries: {}, loans: [] };
  const weeks = computeForecast90(invoices, suppliers, cfg, REF);

  it("13 semaines et encaissement/décaissement bien placés", () => {
    expect(weeks).toHaveLength(13);
    // 10/08 et 12/08 tombent dans la 1re semaine (6→13 août)
    expect(weeks[0].inflow).toBe(1200);
    expect(weeks[0].outflow).toBe(600);
    expect(weeks[0].net).toBe(600);
  });
  it("cumul de trésorerie", () => {
    expect(weeks[weeks.length - 1].cumulative).toBeCloseTo(600, 5);
  });
});
