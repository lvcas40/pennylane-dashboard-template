import { describe, it, expect } from "vitest";
import { loanInterestByMonth } from "./loans";
import type { Loan } from "./types";

describe("loanInterestByMonth", () => {
  it("intérêt du mois de réf = capital × taux mensuel", () => {
    const loans: Loan[] = [{ name: "t", monthly: 660, remainingCapital: 12000, endDate: "2028-01" }];
    const res = loanInterestByMonth(loans, ["2026-07"], "2026-07", 0.04);
    expect(res["2026-07"]).toBeCloseTo(12000 * (0.04 / 12), 2); // 40 €
  });

  it("capital plus élevé dans le passé -> intérêt plus élevé", () => {
    const loans: Loan[] = [{ name: "t", monthly: 660, remainingCapital: 12000, endDate: "2028-01" }];
    const res = loanInterestByMonth(loans, ["2026-01", "2026-07"], "2026-07", 0.04);
    expect(res["2026-01"]).toBeGreaterThan(res["2026-07"]);
  });

  it("ignore un emprunt terminé", () => {
    const loans: Loan[] = [{ name: "fini", monthly: 100, remainingCapital: 1000, endDate: "2026-03" }];
    expect(loanInterestByMonth(loans, ["2026-07"], "2026-07", 0.04)["2026-07"]).toBe(0);
  });

  it("taux 0 -> aucun intérêt", () => {
    const loans: Loan[] = [{ name: "t", monthly: 660, remainingCapital: 12000, endDate: "2028-01" }];
    expect(loanInterestByMonth(loans, ["2026-07"], "2026-07", 0)["2026-07"]).toBe(0);
  });
});
