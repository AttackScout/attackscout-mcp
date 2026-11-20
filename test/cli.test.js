import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, describe, expect, it } from "vitest";
import { AIDE, VERSION, lireArguments, main } from "../src/cli.js";
import * as paquet from "../src/index.js";
import { CLE, SCAN, fauxServeur } from "./aide.js";

const BIN = fileURLToPath(new URL("../bin/attackscout-mcp.js", import.meta.url));
const nettoyage = [];
afterEach(async () => {
  while (nettoyage.length) await nettoyage.pop()();
});

const flux = () => {
  const s = new PassThrough();
  s.texte = "";
  s.on("data", (d) => (s.texte += d));
  return s;
};

describe("lireArguments", () => {
  it("valeurs par défaut", () => {
    expect(lireArguments([])).toEqual({ options: { http: false, port: 3333, host: "127.0.0.1", help: false, version: false, lang: undefined } });
  });
  it("toutes les options", () => {
    expect(lireArguments(["--http", "--port", "8080", "--host", "0.0.0.0", "--lang", "fr", "-h", "-v"]).options).toEqual({
      http: true, port: 8080, host: "0.0.0.0", help: true, version: true, lang: "fr",
    });
    expect(lireArguments(["--help", "--version"]).options).toMatchObject({ help: true, version: true });
  });
  it.each([
    [["--port"], "demande une valeur"],
    [["--host", "--http"], "demande une valeur"],
    [["--port", "abc"], "--port"],
    [["--port", "70000"], "--port"],
    [["--lang", "de"], "--lang"],
    [["--cle", "x"], "option inconnue"],
  ])("refuse %j", (argv, extrait) => {
    expect(lireArguments(argv).error).toContain(extrait);
  });
});

describe("main", () => {
  it("--help, --version, option inconnue", async () => {
    const out = flux();
    const err = flux();
    expect(await main({ argv: ["--help"], env: {}, stdout: out, stderr: err })).toEqual({ code: 0 });
    expect(out.texte).toBe(AIDE);
    out.texte = "";
    expect(await main({ argv: ["--version"], env: {}, stdout: out, stderr: err })).toEqual({ code: 0 });
    expect(out.texte).toBe(`${VERSION}\n`);
    expect(await main({ argv: ["--bof"], env: {}, stdout: out, stderr: err })).toEqual({ code: 2 });
    expect(err.texte).toContain("option inconnue : --bof");
  });

  it("l'aide n'accepte la clé qu'en variable d'environnement", () => {
    expect(AIDE).toContain("jamais en argument");
    expect(paquet.VERSION).toBe(VERSION);
    expect(typeof paquet.creerServeur).toBe("function");
    expect(paquet.normaliserDomaine("a.fr")).toEqual({ domain: "a.fr" });
    expect(paquet.main).toBe(main);
  });

  it("stdio en mémoire : échange JSON-RPC complet, clé lue dans l'environnement", async () => {
    const faux = await fauxServeur();
    nettoyage.push(() => faux.close());
    const stdin = flux();
    const stdout = flux();
    const r = await main({ argv: [], env: { ATTACKSCOUT_API_KEY: ` ${CLE} `, ATTACKSCOUT_API_URL: faux.url, ATTACKSCOUT_LANG: "fr", ATTACKSCOUT_TIMEOUT_MS: "5000" }, stdin, stdout, stderr: flux() });
    expect(r.code).toBe(0);
    nettoyage.push(r.close);
    const envoyer = (m) => stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`);
    envoyer({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
    envoyer({ method: "notifications/initialized" });
    envoyer({ id: 2, method: "tools/call", params: { name: "check_ssl", arguments: { domain: "exemple.fr" } } });
    await vi_attendre(() => stdout.texte.includes('"id":2'));
    expect(stdout.texte).toContain("Note (vue d'ensemble du domaine)");
    expect(stdout.texte).not.toContain(CLE);
    expect(faux.requetes[0].headers.authorization).toBe(`Bearer ${CLE}`);
  });

  it("langue et délai invalides dans l'environnement : valeurs par défaut", async () => {
    const stdin = flux();
    const r = await main({ argv: [], env: { ATTACKSCOUT_LANG: "xx", ATTACKSCOUT_TIMEOUT_MS: "0" }, stdin, stdout: flux(), stderr: flux() });
    nettoyage.push(r.close);
    expect(r.code).toBe(0);
  });

  it("HTTP : démarre sur une adresse libre, annonce l'URL sur stderr", async () => {
    const err = flux();
    const r = await main({ argv: ["--http", "--port", "0"], env: {}, stderr: err });
    nettoyage.push(r.close);
    expect(r.code).toBe(0);
    expect(err.texte).toMatch(/HTTP sur http:\/\/127\.0\.0\.1:\d+\/mcp/);
  });

  it("HTTP sur une adresse IPv6 : l'URL annoncée est entre crochets", async () => {
    const err = flux();
    const r = await main({ argv: ["--http", "--port", "0", "--host", "::1"], env: {}, stderr: err });
    if (r.code === 1) return; // pas d'IPv6 sur cette machine
    nettoyage.push(r.close);
    expect(err.texte).toMatch(/http:\/\/\[::1\]:\d+\/mcp/);
  });

  it("HTTP : port occupé, code 1 sans détail sensible", async () => {
    const occupe = createServer();
    await new Promise((ok) => occupe.listen(0, "127.0.0.1", ok));
    nettoyage.push(() => new Promise((ok) => occupe.close(ok)));
    const err = flux();
    const r = await main({ argv: ["--http", "--port", String(occupe.address().port)], env: { ATTACKSCOUT_API_KEY: CLE }, stderr: err });
    expect(r).toEqual({ code: 1 });
    expect(err.texte).toContain("démarrage impossible (EADDRINUSE)");
    expect(err.texte).not.toContain(CLE);
  });

  it("erreur de démarrage sans code (nom de l'erreur)", async () => {
    const stdin = flux();
    stdin.on = () => {
      throw new TypeError("boum");
    };
    const err = flux();
    expect(await main({ argv: [], env: {}, stdin, stdout: flux(), stderr: err })).toEqual({ code: 1 });
    expect(err.texte).toContain("(TypeError)");
  });
});

async function vi_attendre(condition, delai = 10_000) {
  const debut = Date.now();
  while (!condition()) {
    if (Date.now() - debut > delai) throw new Error("délai dépassé");
    await new Promise((ok) => setTimeout(ok, 20));
  }
}

describe("processus réel", () => {
  it("stdio : vrai échange avec le client du SDK, clé par l'environnement", async () => {
    const faux = await fauxServeur();
    nettoyage.push(() => faux.close());
    const client = new Client({ name: "test", version: "0" });
    nettoyage.push(() => client.close());
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [BIN],
        env: { ATTACKSCOUT_API_KEY: CLE, ATTACKSCOUT_API_URL: faux.url },
        stderr: "pipe",
      }),
    );
    expect(client.getServerVersion()).toMatchObject({ name: "attackscout-mcp", version: VERSION });
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(4);
    const r = await client.callTool({ name: "check_domain", arguments: { domain: "https://www.exemple.fr/" } });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent.grade).toBe(SCAN.grade);
    expect(JSON.stringify(r)).not.toContain(CLE);
    expect(faux.requetes[0].headers["user-agent"]).toBe(`AttackScout-MCP/${VERSION}`);
  });

  it("stdio sans clé : l'outil répond avec « Créer une clé gratuite » (en français)", async () => {
    const client = new Client({ name: "test", version: "0" });
    nettoyage.push(() => client.close());
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [BIN, "--lang", "fr"], env: { ATTACKSCOUT_API_KEY: "" }, stderr: "pipe" }));
    const r = await client.callTool({ name: "check_dns", arguments: { domain: "exemple.fr" } });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain("Créer une clé gratuite");
  });

  it("HTTP : vrai processus, client Streamable HTTP du SDK, lié à 127.0.0.1", async () => {
    const faux = await fauxServeur();
    nettoyage.push(() => faux.close());
    const enfant = spawn(process.execPath, [BIN, "--http", "--port", "0"], {
      env: { ...process.env, ATTACKSCOUT_API_KEY: CLE, ATTACKSCOUT_API_URL: faux.url },
    });
    nettoyage.push(() => enfant.kill());
    let stderr = "";
    enfant.stderr.on("data", (d) => (stderr += d));
    await vi_attendre(() => /:\d+\/mcp/.test(stderr));
    const url = stderr.match(/http:\/\/127\.0\.0\.1:\d+\/mcp/)[0];
    const client = new Client({ name: "test", version: "0" });
    nettoyage.push(() => client.close());
    await client.connect(new StreamableHTTPClientTransport(new URL(url)));
    const r = await client.callTool({ name: "check_email", arguments: { domain: "exemple.fr" } });
    expect(r.structuredContent.issues[0].id).toBe("A10");
  });

  it("le bin sort en erreur sur une option inconnue", async () => {
    const enfant = spawn(process.execPath, [BIN, "--nope"]);
    let stderr = "";
    enfant.stderr.on("data", (d) => (stderr += d));
    const code = await new Promise((ok) => enfant.on("close", ok));
    expect(code).toBe(2);
    expect(stderr).toContain("option inconnue");
  });
});
