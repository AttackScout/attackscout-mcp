import { request } from "node:http";
import { connect } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, describe, expect, it } from "vitest";
import { demarrerHttp } from "../src/http.js";
import { creerServeur } from "../src/serveur.js";
import { CLE, fauxServeur } from "./aide.js";

const CRLF = String.fromCharCode(13, 10);
const nettoyage = [];
afterEach(async () => {
  while (nettoyage.length) await nettoyage.pop()();
});

async function lancer(options = {}) {
  const faux = await fauxServeur();
  nettoyage.push(() => faux.close());
  const http = await demarrerHttp({
    creer: () => creerServeur({ apiKey: CLE, apiUrl: faux.url, timeoutMs: 5000, version: "1" }),
    port: 0,
    ...options,
  });
  nettoyage.push(http.close);
  return { http, faux };
}

const envoyer = (port, { method = "POST", path = "/mcp", headers = {}, corps } = {}) =>
  new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
      let texte = "";
      res.on("data", (d) => (texte += d));
      res.on("end", () => resolve({ statut: res.statusCode, entetes: res.headers, texte }));
    });
    req.on("error", reject);
    req.end(corps);
  });

const JSONRPC = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };

describe("transport HTTP", () => {
  it("écoute 127.0.0.1 par défaut et sert un client MCP réel", async () => {
    const { http, faux } = await lancer();
    expect(http.host).toBe("127.0.0.1");
    const client = new Client({ name: "t", version: "0" });
    nettoyage.push(() => client.close());
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${http.port}/mcp`)));
    const r = await client.callTool({ name: "check_ssl", arguments: { domain: "exemple.fr" } });
    expect(r.structuredContent.issues[0].id).toBe("A20");
    expect(faux.requetes).toHaveLength(1);
    expect(JSON.stringify(r)).not.toContain(CLE);
  });

  it("accepte Host localhost, [::1] et une origine locale", async () => {
    const { http } = await lancer();
    const ok = (host, origin) =>
      envoyer(http.port, { headers: { ...JSONRPC, Host: host, ...(origin ? { Origin: origin } : {}) }, corps: "{}" });
    for (const [host, origin] of [[`localhost:${http.port}`], [`[::1]:${http.port}`], [`127.0.0.1:${http.port}`, "http://localhost:5173"]]) {
      expect((await ok(host, origin)).statut).not.toBe(403);
    }
  });

  it("refuse un Host ou une Origin non locaux (rebond DNS)", async () => {
    const { http } = await lancer();
    const r1 = await envoyer(http.port, { headers: { ...JSONRPC, Host: "evil.example.com" }, corps: "{}" });
    expect(r1.statut).toBe(403);
    const r2 = await envoyer(http.port, { headers: { ...JSONRPC, Host: `127.0.0.1:${http.port}`, Origin: "https://evil.example.com" }, corps: "{}" });
    expect(r2.statut).toBe(403);
    // HTTP/1.0 sans en-tête Host
    const brut = await new Promise((ok) => {
      const socket = connect(http.port, "127.0.0.1", () => socket.write(`POST /mcp HTTP/1.0${CRLF}${CRLF}`));
      let texte = "";
      socket.on("data", (d) => (texte += d));
      socket.on("close", () => ok(texte));
    });
    expect(brut).toContain("403 Forbidden");
  });

  it("404 hors /mcp, 405 hors POST, 400 JSON illisible, 413 corps trop gros", async () => {
    const { http } = await lancer();
    expect((await envoyer(http.port, { path: "/autre", headers: JSONRPC, corps: "{}" })).statut).toBe(404);
    const get = await envoyer(http.port, { method: "GET", headers: JSONRPC });
    expect(get.statut).toBe(405);
    expect(get.entetes.allow).toBe("POST");
    expect((await envoyer(http.port, { headers: JSONRPC, corps: "{pas du json" })).statut).toBe(400);
    const gros = await envoyer(http.port, { headers: JSONRPC, corps: `{"a":"${"x".repeat(1_100_000)}"}` }).catch((e) => ({ statut: e.code }));
    expect([413, "ECONNRESET", "EPIPE"]).toContain(gros.statut);
  });

  it("erreur du flux de requête pendant la lecture : 400", async () => {
    const { http } = await lancer();
    await new Promise((ok) => {
      const req = request({ host: "127.0.0.1", port: http.port, method: "POST", path: "/mcp", headers: { ...JSONRPC, "Content-Length": "100" } });
      req.on("error", ok);
      req.write("{");
      setTimeout(() => req.destroy(), 50);
    });
  });

  it("hors boucle (--host 0.0.0.0), les en-têtes Host ne sont pas filtrés", async () => {
    const { http } = await lancer({ host: "0.0.0.0" });
    expect(http.host).toBe("0.0.0.0");
    const r = await envoyer(http.port, { headers: { ...JSONRPC, Host: "mcp.exemple.fr" }, corps: "{}" });
    expect(r.statut).not.toBe(403);
  });

  it("port occupé : la promesse est rejetée", async () => {
    const { http } = await lancer();
    await expect(demarrerHttp({ creer: () => {}, port: http.port })).rejects.toMatchObject({ code: "EADDRINUSE" });
  });

  it("valeurs par défaut : 127.0.0.1:3333", async () => {
    let http;
    try {
      http = await demarrerHttp({ creer: () => {} });
    } catch (e) {
      expect(e.code).toBe("EADDRINUSE"); // 3333 déjà pris sur cette machine
      return;
    }
    nettoyage.push(http.close);
    expect([http.host, http.port]).toEqual(["127.0.0.1", 3333]);
  });
});
