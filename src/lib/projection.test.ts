import { describe, it, expect } from "vitest";
import { computeProjection, type ProjSource } from "./projection";

const ref = new Date(Date.UTC(2026, 7, 15)); // mois de référence = 2026-07

function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

/** Historique : parc croissant de +2 machines/mois sur `n` mois jusqu'à 2026-07. */
function buildHistory(n: number): ProjSource["invoices"] {
  const inv: ProjSource["invoices"] = [];
  for (let k = 0; k < n; k++) {
    const ym = addMonths("2026-07", -k);
    const machines = 41 - 2 * k; // 2026-07 = 41, chaque mois précédent -2
    for (let c = 0; c < machines; c++)
      inv.push({ channel: "invoice", month: ym, customerId: c, totals: { location: 200 } });
  }
  return inv;
}

const base: ProjSource = {
  d: { contract: { current: 8200 } },
  ch: { activeMachines: 41, fixedRunRate: 900, variableTotal12m: 40000 },
  capexPerMachineHT: 1665,
  cash: { consolidatedBalance: 20000 },
  inv: { cashFloor: 28000 },
  museum: { revenue: 4500, result: 1000 },
  config: { loans: [] },
  p: { salary: 1000 },
  invoices: [],
};

describe("computeProjection", () => {
  it("horizon prolongé jusqu'à décembre (année pleine), récurrent = machines × MRR/machine", () => {
    const r = computeProjection(base, { plan: "tendance", salaryMonthly: 1000 }, ref);
    expect(r.months.length).toBeGreaterThanOrEqual(24);
    expect(r.months[r.months.length - 1].month).toMatch(/-12$/); // finit en décembre
    expect(r.mrrPerMachine).toBeCloseTo(200, 0);
    expect(r.months[0].recurring).toBeCloseTo(r.months[0].machines * r.mrrPerMachine, 3);
  });

  it("plan ajuste le rythme de pose (prudent ≤ tendance ≤ ambitieux)", () => {
    const b2 = { ...base, invoices: buildHistory(7) }; // +2/mois -> tendance 2
    const t = computeProjection(b2, { plan: "tendance", salaryMonthly: 1000 }, ref);
    const p = computeProjection(b2, { plan: "prudent", salaryMonthly: 1000 }, ref);
    const a = computeProjection(b2, { plan: "ambitieux", salaryMonthly: 1000 }, ref);
    expect(t.paceTendance).toBe(2);
    expect(p.pace).toBeLessThanOrEqual(t.pace);
    expect(a.pace).toBeGreaterThanOrEqual(t.pace);
  });

  it("salaire réduit l'EBITDA à l'euro près", () => {
    const lo = computeProjection(base, { plan: "tendance", salaryMonthly: 1000 }, ref);
    const hi = computeProjection(base, { plan: "tendance", salaryMonthly: 1500 }, ref);
    expect(lo.months[0].ebitda - hi.months[0].ebitda).toBeCloseTo(500, 3);
  });

  it("cash(1) = tréso départ + FCF", () => {
    const r = computeProjection(base, { plan: "tendance", salaryMonthly: 1000 }, ref);
    const expected = r.startCash + (r.months[0].ebitda - r.pace * r.capexPerMachine);
    expect(r.months[0].cash).toBeCloseTo(expected, 3);
  });

  it("historique vide -> pace 0 (parc stable)", () => {
    const r = computeProjection(base, { plan: "tendance", salaryMonthly: 1000 }, ref);
    expect(r.pace).toBe(0);
    expect(r.months[23].machines).toBe(41);
  });
});
