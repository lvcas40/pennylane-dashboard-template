import { describe, expect, it } from "vitest";
import { applyLineOverrides, computeDashboard } from "./kpis";
import type { CategoryTotals, Invoice } from "./types";

let seq = 1;
function inv(
  customerId: number,
  name: string,
  date: string,
  parts: Partial<Omit<CategoryTotals, "total">>,
): Invoice {
  const entretien = parts.entretien ?? 0;
  const location = parts.location ?? 0;
  const cafe = parts.cafe ?? 0;
  const oneoff = parts.oneoff ?? 0;
  const nayax = parts.nayax ?? 0;
  const musee = parts.musee ?? 0;
  const total = entretien + location + cafe + oneoff + nayax + musee;
  return {
    id: seq++,
    customerId,
    customerName: name,
    date,
    month: date.slice(0, 7),
    day: Number.parseInt(date.slice(8, 10), 10),
    amountTTC: total,
    amountHT: total,
    currency: "EUR",
    label: "",
    status: "complete",
    totals: { entretien, location, cafe, oneoff, nayax, musee, total },
    channel: nayax > 0 ? "nayax" : musee > 0 ? "musee" : "invoice",
  };
}
const REF = new Date(Date.UTC(2025, 7, 15)); // août 2025 => mois complet de réf = juillet 2025

describe("computeDashboard — modèle par lignes", () => {
  const invoices: Invoice[] = [
    // A : entretien 60 + location 40 = 100 €/mois (contrat récurrent)
    inv(1, "A", "2025-05-01", { entretien: 60, location: 40 }),
    inv(1, "A", "2025-06-01", { entretien: 60, location: 40 }),
    inv(1, "A", "2025-07-01", { entretien: 60, location: 40 }),
    // B : café en baisse (200 -> 150 -> 100)
    inv(2, "B", "2025-05-01", { cafe: 200 }),
    inv(2, "B", "2025-06-01", { cafe: 150 }),
    inv(2, "B", "2025-07-01", { cafe: 100 }),
    // C : vente machine (one-off), nouveau client en juillet
    inv(3, "C", "2025-07-12", { oneoff: 500 }),
  ];
  const data = computeDashboard(invoices, REF);

  it("utilise le dernier mois complet (M-1)", () => {
    expect(data.referenceMonth).toBe("2025-07");
    expect(data.isCurrentMonthPartial).toBe(false);
  });

  it("MRR contrat récurrent = entretien + location + café", () => {
    expect(data.entretien.current).toBe(60);
    expect(data.location.current).toBe(40);
    expect(data.contract.current).toBe(200); // entretien 60 + location 40 + café 100
  });

  it("café du mois + variation", () => {
    expect(data.cafe.current).toBe(100);
    expect(Math.round(data.cafe.changeVsPrev ?? 0)).toBe(-33);
  });

  it("one-off et CA total du mois", () => {
    expect(data.oneoff.current).toBe(500);
    expect(data.caTotal.current).toBe(700);
  });

  it("clients et panier moyen", () => {
    expect(data.clientsThisMonth).toBe(3);
    expect(Math.round(data.averageBasket)).toBe(233);
  });

  it("détecte la contraction du client B", () => {
    expect(data.contractionAlerts).toHaveLength(1);
    expect(data.contractionAlerts[0].name).toBe("B");
    expect(Math.round(data.contractionAlerts[0].dropPct)).toBe(33);
  });

  it("détecte le nouveau client C", () => {
    expect(data.newClients.map((c) => c.name)).toEqual(["C"]);
  });

  it("top client C avec alerte de concentration", () => {
    expect(data.topClients[0].name).toBe("C");
    expect(data.topClients[0].alert).toBe(true);
  });
});

describe("computeDashboard — ventilation d'une facture mixte", () => {
  it("répartit location et café d'une même facture", () => {
    const mixte = inv(9, "MIXTE", "2025-07-01", { entretien: 30, cafe: 120 });
    const data = computeDashboard([mixte], REF);
    expect(data.entretien.current).toBe(30);
    expect(data.cafe.current).toBe(120);
    expect(data.caTotal.current).toBe(150);
  });
});

describe("applyLineOverrides — reclassement manuel des lignes douteuses", () => {
  const base = (): Invoice => ({
    ...inv(1, "VILLEMANDEUR", "2026-07-01", { cafe: 583 }),
    ambiguousLines: [{ key: "42::C3 Piano Black::583", label: "C3 Piano Black", amountHT: 583 }],
  });

  it("sans choix : la ligne reste en café", () => {
    const [out] = applyLineOverrides([base()], {});
    expect(out.totals.cafe).toBe(583);
    expect(out.totals.oneoff).toBe(0);
  });

  it("choix one-off : déplace le montant café -> one-off et alimente le détail", () => {
    const [out] = applyLineOverrides([base()], { "42::C3 Piano Black::583": "oneoff" });
    expect(out.totals.cafe).toBe(0);
    expect(out.totals.oneoff).toBe(583);
    expect(out.oneoffLines).toEqual([{ label: "C3 Piano Black", amountHT: 583 }]);
  });

  it("choix location : déplace le montant café -> location", () => {
    const [out] = applyLineOverrides([base()], { "42::C3 Piano Black::583": "location" });
    expect(out.totals.cafe).toBe(0);
    expect(out.totals.location).toBe(583);
  });
});

describe("computeDashboard — canal Nayax (B2B2C)", () => {
  it("compte Nayax dans le CA mais pas comme un client", () => {
    const data = computeDashboard(
      [
        inv(1, "A", "2025-07-01", { cafe: 300 }),
        inv(-1, "Nayax (B2B2C)", "2025-07-10", { nayax: 200 }),
      ],
      REF,
    );
    expect(data.nayax.current).toBe(200);
    expect(data.cafe.current).toBe(300);
    expect(data.caTotal.current).toBe(500); // café + Nayax
    expect(data.clientsThisMonth).toBe(1); // seul A (pas Nayax)
    expect(data.topClients.map((c) => c.name)).toEqual(["A"]); // Nayax exclu
  });
});
