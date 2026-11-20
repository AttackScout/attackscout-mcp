import { afterEach, describe, expect, it } from "vitest";
import { auditerDomaine, cleUtilisable } from "../src/client.js";
import { CLE, SCAN, fauxServeur, json } from "./aide.js";

let faux;
afterEach(async () => {
  await faux?.close();
  faux = undefined;
});

const appeler = (extra = {}) => auditerDomaine({ apiKey: CLE, apiUrl: faux.url, domain: "exemple.fr", timeoutMs: 5000, version: "9.9.9", ...extra });

describe("auditerDomaine", () => {
  it("envoie un seul POST avec la clé en Bearer et le User-Agent", async () => {
    faux = await fauxServeur();
    const r = await appeler();
    expect(r).toEqual({ ok: true, scan: SCAN });
    expect(faux.requetes).toHaveLength(1);
    const [req] = faux.requetes;
    expect(req.method).toBe("POST");
    expect(req.url).toBe("/api/v1/public/scans");
    expect(req.headers.authorization).toBe(`Bearer ${CLE}`);
    expect(req.headers["user-agent"]).toBe("AttackScout-MCP/9.9.9");
    expect(req.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(req.corps)).toEqual({ domain: "exemple.fr" });
    expect(req.url).not.toContain(CLE);
  });

  it("accepte le 200 du cache", async () => {
    faux = await fauxServeur((_req, _corps, res) => json(res, 200, { ...SCAN, cached: true }));
    expect((await appeler()).scan.cached).toBe(true);
  });

  it("refuse une clé inutilisable sans appel réseau", async () => {
    faux = await fauxServeur();
    expect(await appeler({ apiKey: "cle avec espace" })).toEqual({ ok: false, kind: "invalid_key" });
    expect(await appeler({ apiKey: "cle\nligne" })).toEqual({ ok: false, kind: "invalid_key" });
    expect(faux.requetes).toHaveLength(0);
    expect(cleUtilisable(CLE)).toBe(true);
    expect(cleUtilisable(undefined)).toBe(false);
  });

  it.each([
    [401, { error: { code: "invalid_api_key" } }, { kind: "unauthorized", code: "invalid_api_key" }],
    [403, { error: { code: "insufficient_scope" } }, { kind: "scope", code: "insufficient_scope" }],
    [403, { error: { code: "domain_excluded" } }, { kind: "excluded", code: "domain_excluded" }],
    [403, { error: { code: "autre" } }, { kind: "forbidden", code: "autre" }],
    [403, "pas du json", { kind: "forbidden", code: "" }],
    [422, { error: { code: "invalid_domain" } }, { kind: "invalid_domain", code: "invalid_domain" }],
    [500, { error: { code: "scan_error" } }, { kind: "server", status: 500, code: "scan_error" }],
    [502, null, { kind: "server", status: 502, code: "" }],
  ])("statut %s", async (statut, corps, attendu) => {
    faux = await fauxServeur((_req, _c, res) => {
      if (typeof corps === "string") {
        res.writeHead(statut);
        return res.end(corps);
      }
      json(res, statut, corps);
    });
    expect(await appeler()).toEqual({ ok: false, ...attendu });
  });

  it("lit Retry-After sur 429, ou l'ignore s'il est illisible", async () => {
    faux = await fauxServeur((_req, _c, res) => json(res, 429, { error: { code: "scan_quota_exceeded" } }, { "Retry-After": "120" }));
    expect(await appeler()).toEqual({ ok: false, kind: "rate_limit", code: "scan_quota_exceeded", retryAfter: 120 });
    await faux.close();
    faux = await fauxServeur((_req, _c, res) => json(res, 429, { error: { code: "rate_limited" } }, { "Retry-After": "demain" }));
    expect(await appeler()).toEqual({ ok: false, kind: "rate_limit", code: "rate_limited", retryAfter: undefined });
    await faux.close();
    faux = await fauxServeur((_req, _c, res) => json(res, 429, {}));
    expect((await appeler()).retryAfter).toBeUndefined();
  });

  it("ne renvoie jamais la clé, même si le serveur la cite", async () => {
    faux = await fauxServeur((_req, _c, res) => json(res, 403, { error: { code: `refus_${CLE}` } }));
    const r = await appeler();
    expect(JSON.stringify(r)).not.toContain(CLE);
  });

  it.each([
    ["JSON illisible", (res) => { res.writeHead(200); res.end("<html>"); }],
    ["JSON null", (res) => json(res, 200, null)],
    ["sans constats", (res) => json(res, 200, { id: "x" })],
  ])("réponse 200 inutilisable : %s", async (_nom, repondre) => {
    faux = await fauxServeur((_req, _c, res) => repondre(res));
    expect(await appeler()).toEqual({ ok: false, kind: "bad_response" });
  });

  it("signale le délai dépassé", async () => {
    faux = await fauxServeur(() => {});
    expect(await appeler({ timeoutMs: 100 })).toEqual({ ok: false, kind: "timeout" });
  });

  it("signale une panne réseau, sans détail pouvant contenir la clé", async () => {
    faux = await fauxServeur();
    const url = faux.url;
    await faux.close();
    faux = undefined;
    expect(await auditerDomaine({ apiKey: CLE, apiUrl: url, domain: "exemple.fr", timeoutMs: 2000, version: "1" })).toEqual({ ok: false, kind: "network" });
  });

  it("refuse de suivre une redirection (la clé ne part pas ailleurs)", async () => {
    faux = await fauxServeur((_req, _c, res) => {
      res.writeHead(307, { Location: "http://127.0.0.1:1/vol" });
      res.end();
    });
    expect((await appeler()).kind).toBe("network");
  });

  it("utilise fetch par défaut quand on n'en injecte pas", async () => {
    faux = await fauxServeur();
    expect((await auditerDomaine({ apiKey: CLE, apiUrl: faux.url, domain: "exemple.fr", timeoutMs: 5000, version: "1" })).ok).toBe(true);
  });

  it("accepte un fetch injecté", async () => {
    const r = await auditerDomaine({
      apiKey: CLE,
      apiUrl: "https://attackscout.com",
      domain: "exemple.fr",
      timeoutMs: 5000,
      version: "1",
      fetchImpl: async (url) => {
        expect(String(url)).toBe("https://attackscout.com/api/v1/public/scans");
        throw Object.assign(new Error("abandon"), { name: "AbortError" });
      },
    });
    expect(r).toEqual({ ok: false, kind: "timeout" });
  });
});
