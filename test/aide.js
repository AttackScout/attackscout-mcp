import { createServer } from "node:http";

export const CLE = "as_live_0123456789abcdef0123456789abcdef0123456789abcdef";

/** Résultat d'audit complet, au format ScanResult de l'API. */
export const SCAN = {
  id: "scan-1",
  domain: "exemple.fr",
  siteHost: "www.exemple.fr",
  createdAt: "2026-11-19T10:00:00Z",
  durationMs: 1200,
  grade: "C",
  gradingVersion: "2026.1",
  unverifiable: 1,
  coverage: { verified: 40, total: 44 },
  fixesToA: ["Publier une politique DMARC", "Renouveler le certificat"],
  findings: [
    { id: "A10", family: "email", status: "fail", severity: "high", code: "dmarc_missing" },
    { id: "A2", family: "email", status: "fail", severity: "medium", code: "spf_softfail", details: { mechanism: "~all" } },
    { id: "A1", family: "email", status: "fail", severity: "medium", code: "spf_lookup" },
    { id: "A3", family: "email", status: "pass", code: "dkim_ok" },
    { id: "A20", family: "web", status: "fail", severity: "critical", code: "cert_expires_soon", details: { days: "9" } },
    { id: "A21", family: "web", status: "pass", code: "tls13" },
    { id: "A22", family: "web", status: "unverifiable", code: "ocsp" },
    { id: "A23", family: "web", status: "fail", severity: "low", code: "old", superseded: true },
    { id: "A30", family: "domain", status: "fail", severity: "low", code: "caa_missing" },
    { id: "A31", family: "domain", status: "pass", code: "domain_ok" },
    { id: "A40", family: "http", status: "fail", code: "no_csp" },
  ],
  deadlines: [
    { date: "2026-11-28T00:00:00Z", control: "A20", code: "cert_expires_soon", urgency: "now", details: { host: "exemple.fr" } },
    { date: "2027-02-01T00:00:00Z", control: "A31", code: "domain_expiry", urgency: "plan" },
  ],
  dnsFixes: [
    { control: "A10", code: "dmarc_missing", type: "TXT", name: "_dmarc.exemple.fr", value: "v=DMARC1; p=none", ttl: 3600 },
    { control: "A30", code: "caa_missing", type: "CAA", name: "exemple.fr", value: '0 issue "letsencrypt.org"', ttl: 3600 },
    { control: "A99", code: "autre", type: "MX", name: "exemple.fr", value: "10 mx.exemple.fr", ttl: 3600 },
  ],
};

/** Résultat minimal : note partielle, rien d'optionnel. */
export const SCAN_MINIMAL = {
  id: "scan-2",
  domain: "vide.fr",
  grade: "",
  findings: [],
};

/**
 * Faux serveur AttackScout. handler(req, corps, res) peut répondre lui-même ;
 * sinon réponse 201 avec SCAN. Enregistre les requêtes reçues.
 */
export async function fauxServeur(handler) {
  const requetes = [];
  const serveur = createServer(async (req, res) => {
    const morceaux = [];
    for await (const m of req) morceaux.push(m);
    const corps = Buffer.concat(morceaux).toString("utf8");
    requetes.push({ method: req.method, url: req.url, headers: req.headers, corps });
    if (handler) return handler(req, corps, res);
    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify(SCAN));
  });
  await new Promise((ok) => serveur.listen(0, "127.0.0.1", ok));
  return {
    requetes,
    url: `http://127.0.0.1:${serveur.address().port}`,
    close: () =>
      new Promise((ok) => {
        serveur.close(() => ok());
        serveur.closeAllConnections();
      }),
  };
}

export const json = (res, statut, corps, entetes = {}) => {
  res.writeHead(statut, { "Content-Type": "application/json", ...entetes });
  res.end(JSON.stringify(corps));
};
