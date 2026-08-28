import { describe, expect, it } from "vitest";
import { categoryFromTag, classifyCharge } from "./classify-charges";

describe("classifyCharge — nature d'une facture fournisseur", () => {
  it("CAPEX : JURA / EVOCA au-dessus de 1 000 € HT", () => {
    expect(classifyCharge("JURA FRANCE", 4757)).toBe("capex");
    expect(classifyCharge("EVOCA FRANCE", 6367)).toBe("capex");
  });

  it("pièces détachées : JURA / EVOCA en dessous de 1 000 € = achats variables", () => {
    expect(classifyCharge("JURA FRANCE", 250)).toBe("variable");
    expect(classifyCharge("EVOCA FRANCE", 999)).toBe("variable");
  });

  it("achats variables : café, lait, consommables", () => {
    expect(classifyCharge("LES TORREFACTEURS NORMANDS", 800)).toBe("variable");
    expect(classifyCharge("ORLE CASH", 131)).toBe("variable");
    expect(classifyCharge("FERME DE LETOURVILLE", 90)).toBe("variable");
    expect(classifyCharge("COVIFRUIT", 60)).toBe("variable");
    expect(classifyCharge("MAG'PLUS", 40)).toBe("variable");
  });

  it("charges fixes : abonnements, services, banque", () => {
    expect(classifyCharge("I2MP", 120)).toBe("fixed");
    expect(classifyCharge("APPLIC SYSTEMES CAISSES ENREGISTREUSES", 143)).toBe("fixed");
    expect(classifyCharge("PENNYLANE", 30)).toBe("fixed");
    expect(classifyCharge("ALTAIR", 50)).toBe("fixed");
    expect(classifyCharge("CREDIT MUTUEL", 15)).toBe("fixed");
  });

  it("autres charges ponctuelles : le reste", () => {
    expect(classifyCharge("MONJOBSAISONNIER", 816)).toBe("other");
    expect(classifyCharge("Un fournisseur inconnu", 500)).toBe("other");
  });
});

describe("categoryFromTag — priorité au tag analytique Pennylane", () => {
  it("tags de nature -> catégorie", () => {
    expect(categoryFromTag("Café")).toBe("variable");
    expect(categoryFromTag("Consommables")).toBe("variable");
    expect(categoryFromTag("Recyclage Café")).toBe("variable");
    expect(categoryFromTag("Accessoires JURA")).toBe("variable");
    expect(categoryFromTag("Fournisseur café du musée")).toBe("variable");
    expect(categoryFromTag("CSA externalisé - Jura")).toBe("variable");
    expect(categoryFromTag("Loyers")).toBe("fixed");
    expect(categoryFromTag("Bureaux")).toBe("fixed");
    expect(categoryFromTag("Finance & Compta")).toBe("fixed");
    expect(categoryFromTag("Frais bancaires")).toBe("fixed");
  });

  it("tags non-nature (nom fournisseur, vide) -> null (repli sur la règle)", () => {
    expect(categoryFromTag("Jura")).toBeNull();
    expect(categoryFromTag("EVOCA")).toBeNull();
    expect(categoryFromTag("Vente comptant")).toBeNull();
    expect(categoryFromTag("Equipement")).toBeNull();
    expect(categoryFromTag(null)).toBeNull();
    expect(categoryFromTag("")).toBeNull();
  });
});
