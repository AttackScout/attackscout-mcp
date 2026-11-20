import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";
import { creerServeur } from "../src/serveur.js";
import { CLE, SCAN, fauxServeur, json } from "./aide.js";

let faux;
let client;
afterEach(async () => {
  await client?.close();
  await faux?.close();
  faux = client = undefined;
});

async function brancher(options = {}, handler) {
  faux = await fauxServeur(handler);
  const serveur = creerServeur({ apiKey: CLE, apiUrl: faux.url, timeoutMs: 5000, version: "1.2.3", ...options });
  const [a, b] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0" });
  await Promise.all([serveur.connect(a), client.connect(b)]);
  return client;
}

const appeler = (nom, domain = "https://www.exemple.fr/") => client.callTool({ name: nom, arguments: { domain } });
const texte = (r) => r.content[0].text;

describe("serveur MCP", () => {
  it("expose les quatre outils en lecture seule", async () => {
    await brancher();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(["check_domain", "check_ssl", "check_dns", "check_email"]);
    for (const t of tools) {
      expect(t.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: true });
      expect(t.inputSchema.required).toEqual(["domain"]);
      expect(JSON.stringify(t.inputSchema)).not.toMatch(/key|cle/i);
    }
  });

  it("check_domain : markdown, contenu structuré, domaine normalisé, lien utm", async () => {
    await brancher();
    const r = await appeler("check_domain");
    expect(r.isError).toBeFalsy();
    expect(texte(r)).toContain("**Grade : C**");
    expect(texte(r)).toContain("utm_source=mcp&utm_medium=agent&utm_campaign=mcp-check");
    expect(r.structuredContent.domain).toBe("exemple.fr");
    expect(JSON.parse(faux.requetes[0].corps)).toEqual({ domain: "exemple.fr" });
    expect(JSON.stringify(r)).not.toContain(CLE);
  });

  it.each([
    ["check_ssl", "A20"],
    ["check_dns", "A30"],
    ["check_email", "A10"],
  ])("%s filtre le même audit", async (nom, id) => {
    await brancher();
    const r = await appeler(nom);
    expect(r.structuredContent.issues[0].id).toBe(id);
    expect(r.structuredContent.theme).toBe(nom.replace("check_", ""));
  });

  it("un seul appel d'API par outil", async () => {
    await brancher();
    await appeler("check_ssl");
    expect(faux.requetes).toHaveLength(1);
  });

  it("répond en français quand on le demande", async () => {
    await brancher({ lang: "fr" });
    expect(texte(await appeler("check_domain"))).toContain("**Note : C**");
  });

  it.each([
    ["192.168.0.1", "IP addresses are refused"],
    ["localhost", "Local names"],
    ["ftp://exemple.fr", "http:// and https://"],
    ["", "Give a domain name"],
    ["pas un domaine", "not a valid public domain"],
  ])("refuse %s sans appeler l'API", async (domain, extrait) => {
    await brancher();
    const r = await appeler("check_domain", domain);
    expect(r.isError).toBe(true);
    expect(texte(r)).toContain(extrait);
    expect(faux.requetes).toHaveLength(0);
  });

  it("sans clé : isError, lien de création avec utm et mode d'emploi", async () => {
    await brancher({ apiKey: undefined });
    const r = await appeler("check_domain");
    expect(r.isError).toBe(true);
    expect(texte(r)).toContain("Create a free key");
    expect(texte(r)).toContain("https://attackscout.com/espace/cles?utm_source=mcp&utm_medium=agent&utm_campaign=mcp-cle");
    expect(texte(r)).toContain("ATTACKSCOUT_API_KEY");
    expect(faux.requetes).toHaveLength(0);
  });

  it("sans clé, en français : « Créer une clé gratuite »", async () => {
    await brancher({ apiKey: undefined, lang: "fr" });
    expect(texte(await appeler("check_ssl"))).toContain("Créer une clé gratuite");
  });

  it("clé mal formée", async () => {
    await brancher({ apiKey: "cle avec espace" });
    const r = await appeler("check_domain");
    expect(r.isError).toBe(true);
    expect(texte(r)).toContain("not a valid key");
    expect(texte(r)).not.toContain("cle avec espace");
  });

  it.each([
    [401, { error: { code: "invalid_api_key" } }, {}, "refused the key"],
    [403, { error: { code: "insufficient_scope" } }, {}, "scans:write"],
    [403, { error: { code: "domain_excluded" } }, {}, "asked not to be audited"],
    [403, { error: { code: "x" } }, {}, "refused this request"],
    [422, { error: { code: "domain_not_found" } }, {}, "does not accept exemple.fr"],
    [429, { error: { code: "scan_quota_exceeded" } }, { "Retry-After": "300" }, "Try again in 300 s"],
    [429, { error: { code: "rate_limited" } }, {}, "Quota reached."],
    [500, { error: { code: "scan_error" } }, {}, "HTTP 500"],
  ])("erreur %s de l'API : message utile", async (statut, corps, entetes, extrait) => {
    await brancher({}, (_req, _c, res) => json(res, statut, corps, entetes));
    const r = await appeler("check_domain");
    expect(r.isError).toBe(true);
    expect(texte(r)).toContain(extrait);
    expect(JSON.stringify(r)).not.toContain(CLE);
  });

  it("401 et 403 pointent vers la création d'une clé", async () => {
    await brancher({}, (_req, _c, res) => json(res, 401, { error: { code: "invalid_api_key" } }));
    expect(texte(await appeler("check_domain"))).toContain("utm_campaign=mcp-cle");
  });

  it("réponse illisible", async () => {
    await brancher({}, (_req, _c, res) => json(res, 200, { id: "x" }));
    expect(texte(await appeler("check_domain"))).toContain("cannot read");
  });

  it("délai dépassé", async () => {
    await brancher({ timeoutMs: 100 }, () => {});
    const r = await appeler("check_domain");
    expect(r.isError).toBe(true);
    expect(texte(r)).toContain("did not answer within 0 s");
  });

  it("panne réseau", async () => {
    await brancher({ apiUrl: "http://127.0.0.1:1" });
    const r = await appeler("check_domain");
    expect(r.isError).toBe(true);
    expect(texte(r)).toContain("network error");
  });

  it("tous les messages d'erreur existent en français", async () => {
    const cas = [
      [401, { error: { code: "x" } }, {}, "a refusé la clé"],
      [403, { error: { code: "insufficient_scope" } }, {}, "portée scans:write"],
      [403, { error: { code: "domain_excluded" } }, {}, "a demandé à ne pas être audité"],
      [403, { error: { code: "x" } }, {}, "a refusé cette demande"],
      [422, { error: { code: "x" } }, {}, "accepte pas"],
      [429, { error: { code: "x" } }, { "Retry-After": "5" }, "Réessayez dans 5 s"],
      [429, { error: { code: "x" } }, {}, "Quota atteint."],
      [500, { error: { code: "x" } }, {}, "HTTP 500"],
      [200, { id: "x" }, {}, "ne sait pas lire"],
    ];
    for (const [statut, corps, entetes, extrait] of cas) {
      await brancher({ lang: "fr" }, (_req, _c, res) => json(res, statut, corps, entetes));
      const r = await appeler("check_domain");
      expect(r.isError).toBe(true);
      expect(texte(r)).toContain(extrait);
      await client.close();
      await faux.close();
    }
    for (const domain of ["1.2.3.4", "localhost", "ftp://a.fr", "", "xx"]) {
      await brancher({ lang: "fr" });
      expect((await appeler("check_domain", domain)).isError).toBe(true);
      await client.close();
      await faux.close();
    }
    await brancher({ lang: "fr", apiKey: "a b" });
    expect(texte(await appeler("check_domain"))).toContain("n'est pas une clé valide");
    await client.close();
    await faux.close();
    await brancher({ lang: "fr", timeoutMs: 100 }, () => {});
    expect(texte(await appeler("check_domain"))).toContain("n'a pas répondu");
    await client.close();
    await faux.close();
    await brancher({ lang: "fr", apiUrl: "http://127.0.0.1:1" });
    expect(texte(await appeler("check_domain"))).toContain("injoignable");
  });

  it("valeurs par défaut : API publique, délai de 90 s, anglais", async () => {
    const appels = [];
    const serveur = creerServeur({
      apiKey: CLE,
      version: "1",
      fetchImpl: async (url, init) => {
        appels.push([String(url), init.headers.Authorization]);
        return new Response(JSON.stringify(SCAN), { status: 201, headers: { "Content-Type": "application/json" } });
      },
    });
    const [a, b] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: "test", version: "0" });
    await Promise.all([serveur.connect(a), client.connect(b)]);
    const r = await appeler("check_domain");
    expect(r.isError).toBeFalsy();
    expect(appels).toEqual([["https://attackscout.com/api/v1/public/scans", `Bearer ${CLE}`]]);
  });
});
