import { readFileSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DEFAULT_API_URL, DEFAULT_TIMEOUT_MS } from "./client.js";
import { demarrerHttp } from "./http.js";
import { creerServeur } from "./serveur.js";
import { LANGS } from "./textes.js";

export const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

export const AIDE = `attackscout-mcp ${VERSION}: AttackScout MCP server (grade A-F, SSL, DNS and email checks of a domain)

Usage: attackscout-mcp [--http [--port 3333] [--host 127.0.0.1]] [--lang en|fr]

  (no option)    stdio transport (Cursor, VS Code, desktop MCP clients...)
  --http         Streamable HTTP transport on /mcp, bound to 127.0.0.1 by default
  --port N       HTTP port (default 3333)
  --host H       listening address, 127.0.0.1 unless you say otherwise
  --lang L       language of the answers: en (default) or fr (or ATTACKSCOUT_LANG)

Environment variables:
  ATTACKSCOUT_API_KEY   free API key (https://attackscout.com/espace/cles), never an argument
  ATTACKSCOUT_API_URL   API address (default ${DEFAULT_API_URL})
`;

/** Lit les arguments. Retour : { options } ou { error }. */
export function lireArguments(argv) {
  const options = { http: false, port: 3333, host: "127.0.0.1", help: false, version: false, lang: undefined };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--http") options.http = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--version" || arg === "-v") options.version = true;
    else if (arg === "--port" || arg === "--host" || arg === "--lang") {
      const valeur = argv[++i];
      if (valeur === undefined || valeur.startsWith("--")) return { error: `${arg} needs a value` };
      if (arg === "--host") options.host = valeur;
      else if (arg === "--lang") {
        if (!LANGS.includes(valeur)) return { error: `--lang: ${LANGS.join(" or ")}` };
        options.lang = valeur;
      } else {
        if (!/^\d{1,5}$/.test(valeur) || Number(valeur) > 65535) return { error: "--port: integer from 0 to 65535" };
        options.port = Number(valeur);
      }
    } else return { error: `unknown option: ${arg}` };
  }
  return { options };
}

/**
 * Point d'entrée. Retourne { code } ou, une fois lancé, { code: 0, close }.
 * Rien n'est écrit sur stdout en mode stdio en dehors du protocole.
 */
export async function main({ argv, env, stdin = process.stdin, stdout = process.stdout, stderr = process.stderr, fetchImpl }) {
  const lu = lireArguments(argv);
  if (lu.error) {
    stderr.write(`${lu.error}\n\n${AIDE}`);
    return { code: 2 };
  }
  const { options } = lu;
  if (options.help) {
    stdout.write(AIDE);
    return { code: 0 };
  }
  if (options.version) {
    stdout.write(`${VERSION}\n`);
    return { code: 0 };
  }
  const lang = options.lang ?? (LANGS.includes(env.ATTACKSCOUT_LANG) ? env.ATTACKSCOUT_LANG : "en");
  const timeoutMs = Number(env.ATTACKSCOUT_TIMEOUT_MS) > 0 ? Number(env.ATTACKSCOUT_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
  const creer = () =>
    creerServeur({
      apiKey: env.ATTACKSCOUT_API_KEY?.trim() || undefined,
      apiUrl: env.ATTACKSCOUT_API_URL || DEFAULT_API_URL,
      timeoutMs,
      lang,
      version: VERSION,
      fetchImpl,
    });
  try {
    if (options.http) {
      const http = await demarrerHttp({ creer, host: options.host, port: options.port });
      stderr.write(`attackscout-mcp ${VERSION}: HTTP on http://${http.host.includes(":") ? `[${http.host}]` : http.host}:${http.port}/mcp\n`);
      return { code: 0, close: http.close };
    }
    const serveur = creer();
    await serveur.connect(new StdioServerTransport(stdin, stdout));
    return { code: 0, close: () => serveur.close() };
  } catch (e) {
    stderr.write(`attackscout-mcp: could not start (${e.code ?? e.name})\n`);
    return { code: 1 };
  }
}
