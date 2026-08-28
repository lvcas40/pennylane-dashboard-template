import { describe, expect, it } from "vitest";
import { amortizationForMonth, computeCharges, inferSubcategory } from "./charges";
import type { Invoice, SupplierInvoice } from "./types";

describe("inferSubcategory — sous-catégorie inférée des factures sans tag", () => {
  it("infère depuis le nom du fournisseur", () => {
    expect(inferSubcategory("LES TORREFACTEURS NORMANDS")).toBe("Café");
    expect(inferSubcategory("ALTAIR ECO EXPERTISES")).toBe("Comptabilité & expertise");
    expect(inferSubcategory("ALAN INSURANCE")).toBe("Assurance & mutuelle");
    expect(inferSubcategory("JURA FRANCE")).toBe("Machines & pièces");
    expect(inferSubcategory("UNITED PARCEL SERVICE FRANCE SAS")).toBe("Logistique & déplacements");
    expect(inferSubcategory("BRICO DEPOT")).toBe("Aménagement & travaux");
    expect(inferSubcategory("Fournisseur totalement inconnu")).toBe("Divers");
  });
});

let seq = 1;
function sup(name: string, date: string, amountHT: number, category: SupplierInvoice["category"]): SupplierInvoice {
  return {
    id: seq++,
    supplierId: name.charCodeAt(0),
    supplierName: name,
    date,
    month: date.slice(0, 7),
    amountTTC: amountHT * 1.2,
    amountHT,
    remainingTTC: 0,
    remainingHT: 0,
    deadline: null,
    paid: true,
    category,
    label: name,
  };
}
const REF = new Date(Date.UTC(2026, 7, 15)); // août 2026 => mois de réf = juillet 2026

describe("amortizationForMonth — linéaire sur 60 mois", () => {
  const sis = [sup("JURA FRANCE", "2026-06-10", 6000, "capex")]; // 100 €/mois de juin 2026 à mai 2031
  it("100 €/mois pendant la fenêtre active", () => {
    expect(amortizationForMonth(sis, "2026-06")).toBeCloseTo(100, 5);
    expect(amortizationForMonth(sis, "2031-05")).toBeCloseTo(100, 5);
  });
  it("0 avant l'achat et après 60 mois", () => {
    expect(amortizationForMonth(sis, "2026-05")).toBe(0);
    expect(amortizationForMonth(sis, "2031-06")).toBe(0);
  });
});

describe("computeCharges — bloc charges", () => {
  const sis: SupplierInvoice[] = [
    sup("I2MP", "2026-05-01", 300, "fixed"),
    sup("I2MP", "2026-06-01", 300, "fixed"),
    sup("I2MP", "2026-07-01", 300, "fixed"),
    sup("LES TORREFACTEURS NORMANDS", "2026-07-05", 400, "variable"),
    sup("JURA FRANCE", "2026-07-02", 6000, "capex"),
  ];
  const invs: Invoice[] = [
    {
      id: 1,
      customerId: 1,
      customerName: "A",
      date: "2026-07-01",
      month: "2026-07",
      day: 1,
      amountTTC: 1000,
      amountHT: 1000,
      currency: "EUR",
      label: "",
      status: "paid",
      totals: { entretien: 0, location: 0, cafe: 1000, oneoff: 0, nayax: 0, musee: 0, total: 1000 },
      channel: "invoice",
    },
  ];
  const c = computeCharges(sis, invs, REF);

  it("run rate fixes = moyenne 3 mois", () => {
    expect(c.fixedRunRate).toBeCloseTo(300, 5);
    expect(c.fixedCurrent).toBe(300);
  });
  it("CAPEX du mois + dotation aux amortissements", () => {
    expect(c.capexCurrent).toBe(6000);
    expect(c.amortizationCurrent).toBeCloseTo(100, 5);
  });
  it("marge café : coût torréfacteurs / revenu café", () => {
    const july = c.cafeMargin.find((p) => p.month === "2026-07");
    expect(july?.cost).toBe(400);
    expect(july?.revenue).toBe(1000);
    expect(july?.costRatioPct).toBeCloseTo(40, 5);
  });
});
