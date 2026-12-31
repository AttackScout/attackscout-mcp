import { describe, expect, it } from "vitest";
import { rendreResultat } from "../src/format.js";
import { SCAN, SCAN_MINIMAL } from "./aide.js";

const UTM = "utm_source=mcp&utm_medium=agent&utm_campaign=mcp-check";

describe("rendreResultat", () => {
  it("check_domain : note, points triés par gravité, chemin vers A, échéances, lien", () => {
    const { text, structured } = rendreResultat({ theme: "domain", scan: SCAN, lang: "en" });
    expect(text).toContain("# Domain overview : exemple.fr");
    expect(text).toContain("**Grade : C** (40 of 44 checks verified)");
    expect(text.indexOf("A20")).toBeLessThan(text.indexOf("A10"));
    expect(text).toContain("mechanism=~all");
    expect(text).not.toContain("A23");
    expect(text).toContain("Publier une politique DMARC");
    expect(text).toContain("2026-11-28 : A20");
    expect(text.trim().endsWith(`https://attackscout.com/en/pricing?${UTM}`)).toBe(true);
    expect(structured.grade).toBe("C");
    expect(structured.partial).toBe(false);
    expect(structured.counts).toEqual({ passed: 3, toFix: 6, unverifiable: 1 });
    expect(structured.issues.map((i) => i.id)).toEqual(["A20", "A10", "A1", "A2", "A30", "A40"]);
    expect(structured.fixesToA).toHaveLength(2);
    expect(structured.dnsFixes).toBeUndefined();
    expect(structured.subscribeUrl).toContain(UTM);
    expect(structured.issues.find((i) => i.id === "A40").severity).toBeNull();
  });

  it("check_ssl : la famille web de l'API (certificat, TLS, HTTPS)", () => {
    const { text, structured } = rendreResultat({ theme: "ssl", scan: SCAN, lang: "en" });
    expect(structured.issues.map((i) => i.id)).toEqual(["A20"]);
    expect(structured.counts).toEqual({ passed: 1, toFix: 1, unverifiable: 1 });
    expect(structured.deadlines.map((d) => d.control)).toEqual(["A20"]);
    expect(structured.deadlines[0].details).toEqual({ host: "exemple.fr" });
    expect(structured.fixesToA).toBeUndefined();
    expect(text).toContain("SSL/TLS and HTTPS");
    expect(text).not.toContain("DMARC");
  });

  it("check_dns : famille domain, avec correctifs prêts à coller", () => {
    const { text, structured } = rendreResultat({ theme: "dns", scan: SCAN, lang: "en" });
    expect(structured.issues.map((i) => i.id)).toEqual(["A30"]);
    expect(structured.deadlines.map((d) => d.control)).toEqual(["A31"]);
    expect(structured.deadlines[0].details).toEqual({});
    expect(structured.dnsFixes.map((c) => c.control)).toEqual(["A30"]);
    expect(text).toContain("`CAA exemple.fr`");
    expect(text).toContain("DNS records ready to paste");
  });

  it("check_email en français", () => {
    const { text, structured } = rendreResultat({ theme: "email", scan: SCAN, lang: "fr" });
    expect(text).toContain("Sécurité e-mail");
    expect(text).toContain("À corriger");
    expect(structured.issues.map((i) => i.id)).toEqual(["A10", "A1", "A2"]);
    expect(structured.dnsFixes.map((c) => c.control)).toEqual(["A10"]);
    expect(text.trim().endsWith(`https://attackscout.com/fr/tarifs?${UTM}`)).toBe(true);
  });

  it("note partielle, rien d'optionnel, résultat du cache", () => {
    const { text, structured } = rendreResultat({ theme: "domain", scan: { ...SCAN_MINIMAL, cached: true }, lang: "en" });
    expect(structured).toMatchObject({ grade: null, partial: true, coverage: null, cached: true, issues: [], deadlines: [], fixesToA: [] });
    expect(text).toContain("partial");
    expect(text).toContain("No check of this area");
    expect(text).not.toContain("Nothing to fix");
    expect(text).toContain("Served from the 24 h cache.");
    expect(text).not.toContain("How to reach an A");
  });

  it("cache avec date du prochain audit, thème sans note", () => {
    const scan = { ...SCAN_MINIMAL, cached: true, nextAuditAt: "2026-11-20T08:00:00Z" };
    const { text } = rendreResultat({ theme: "ssl", scan, lang: "fr" });
    expect(text).toContain("à partir du 2026-11-20");
    expect(text).toContain("Note (vue d'ensemble du domaine) : partielle");
    expect(text).toContain("Aucun contrôle de ce thème");
    expect(text).not.toContain("Rien à corriger");
  });

  it("cache : les deux langues, avec et sans date", () => {
    const base = { ...SCAN_MINIMAL, cached: true };
    expect(rendreResultat({ theme: "dns", scan: { ...base, nextAuditAt: "2026-11-20T08:00:00Z" }, lang: "en" }).text).toContain("from 2026-11-20");
    expect(rendreResultat({ theme: "dns", scan: base, lang: "fr" }).text).toContain("cache de 24 h.");
  });

  it("sans identifiant de résultat", () => {
    const { structured } = rendreResultat({ theme: "domain", scan: { domain: "x.fr", grade: "A", findings: [] }, lang: "en" });
    expect(structured.resultId).toBeNull();
  });
});
