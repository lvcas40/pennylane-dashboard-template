import { describe, expect, it } from "vitest";
import { classifyLine, computeInvoiceTotals } from "./classify";
import type { InvoiceLine, LineCategory } from "./types";

describe("classifyLine — nature d'une ligne de facture", () => {
  it("classe le forfait entretien/service en entretien", () => {
    expect(classifyLine("Entretien de la machine et Service Cena Café", "Forfait", 149)).toBe(
      "entretien",
    );
  });

  it("classe le café / les denrées en café", () => {
    expect(classifyLine("Colombie", "kilogram", 375)).toBe("cafe");
    expect(classifyLine("Mélange Maison", "kilogram", 96)).toBe("cafe");
  });

  it("classe les consommables (gobelets, bâtonnets, sucrettes) en café", () => {
    expect(classifyLine("Gobelets en carton kraft - Lot de 1000", "Lot", 31.5)).toBe("cafe");
    expect(classifyLine("Bâtonnets en bois - Lot de 1000", "Lot", 10)).toBe("cafe");
  });

  it("classe le loyer mensuel d'une machine (unité Machine, petit montant) en location", () => {
    expect(classifyLine("WE6", "Machine", 53)).toBe("location");
    expect(classifyLine("X4 Dark Inox", "Machine", 104)).toBe("location");
    expect(classifyLine("GIGA X3C", "Machine", 250)).toBe("location");
  });

  it("classe la vente d'une machine (unité Machine, montant élevé) en one-off", () => {
    expect(classifyLine("GIGA X3C", "Machine", 2500)).toBe("oneoff");
    expect(classifyLine("X4 Dark Inox", "Machine", 2068)).toBe("oneoff");
  });

  it("un modèle de machine à petit montant (sans unité Machine) n'est pas un one-off", () => {
    // ex. pièce liée à une install / placement : ne doit pas polluer le one-off
    expect(classifyLine("E4 Piano Black - JURA", "piece", 180)).toBe("cafe");
  });

  it("une vente de machine 'à la pièce' (modèle + montant élevé) est un one-off", () => {
    expect(classifyLine("W4", "piece", 2831)).toBe("oneoff");
    expect(classifyLine("C3 Piano Black", "piece", 1500)).toBe("oneoff");
  });

  it("l'annulation d'une vente (montant négatif élevé) reste en one-off, pas en location", () => {
    expect(classifyLine("X4 Dark Inox", "Machine", -1278.75)).toBe("oneoff");
    expect(classifyLine("W4", "piece", -2831)).toBe("oneoff");
  });

  it("ne confond pas les cafés avec des modèles de machines", () => {
    expect(classifyLine("Blend Cena Café & Comptoirs Jeanne d'Arc", "kilogram", 200)).toBe("cafe");
    expect(classifyLine("Café de Colombie bio", "kilogram", 100)).toBe("cafe");
    expect(classifyLine("Sucrettes - Boite de 500", "Lot", 15)).toBe("cafe");
  });

  it("une machine mise à disposition (0 €) tombe en location (loyer nul)", () => {
    expect(classifyLine("GIGA X3C", "Machine", 0)).toBe("location");
  });

  it("classe une prestation / intervention en one-off", () => {
    expect(classifyLine("Intervention CSA sur site", "Forfait", 300)).toBe("oneoff");
  });
});

describe("computeInvoiceTotals — ventilation par nature", () => {
  const line = (cat: LineCategory, ht: number): InvoiceLine => ({
    label: cat,
    unit: "",
    amountTTC: ht,
    amountHT: ht,
    vatRate: "",
    category: cat,
  });

  it("ventile chaque ligne selon sa catégorie", () => {
    const totals = computeInvoiceTotals("Client X", [line("location", 30), line("cafe", 120)]);
    expect(totals.location).toBe(30);
    expect(totals.cafe).toBe(120);
    expect(totals.total).toBe(150);
  });

  it("l'override client force TOUTES les lignes dans une catégorie", () => {
    const totals = computeInvoiceTotals("JURA FRANCE", [line("cafe", 100), line("cafe", 50)], {
      byCustomerName: { "JURA FRANCE": "oneoff" },
    });
    expect(totals.oneoff).toBe(150);
    expect(totals.cafe).toBe(0);
  });
});
