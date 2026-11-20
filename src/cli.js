import { readFileSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DEFAULT_API_URL, DEFAULT_TIMEOUT_MS } from "./client.js";
import { demarrerHttp } from "./http.js";
import { creerServeur } from "./serveur.js";
import { LANGS } from "./textes.js";

export const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

export const AIDE = `attackscout-mcp ${VERSION} : serveur MCP AttackScout (note A-F, SSL, DNS, e-mail d'un domaine)

Usage : attackscout-mcp [--http [--port 3333] [--host 127.0.0.1]] [--lang en|fr]

  (sans option)  transport stdio (Cursor, VS Code, desktop MCP clients...)
  --http         transport HTTP Streamable sur /mcp, lié à 127.0.0.1 par défaut
  --port N       port HTTP (défaut 3333)
  --host H       adresse d'écoute, explicite pour autre chose que 127.0.0.1
  --lang L       langue des réponses : en (défaut) ou fr (ou ATTACKSCOUT_LANG)

Variables d'environnement :
  ATTACKSCOUT_API_KEY   clé d'API gratuite (https://attackscout.com/espace/cles), jamais en argument
  ATTACKSCOUT_API_URL   adresse de l'API (défaut ${DEFAULT_API_URL})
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
      if (valeur === undefined || valeur.startsWith("--")) return { error: `${arg} demande une valeur` };
      if (arg === "--host") options.host = valeur;
      else if (arg === "--lang") {
        if (!LANGS.includes(valeur)) return { error: `--lang : ${LANGS.join(" ou ")}` };
        options.lang = valeur;
      } else {
        if (!/^\d{1,5}$/.test(valeur) || Number(valeur) > 65535) return { error: "--port : entier de 0 à 65535" };
        options.port = Number(valeur);
      }
    } else return { error: `option inconnue : ${arg}` };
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
      stderr.write(`attackscout-mcp ${VERSION} : HTTP sur http://${http.host.includes(":") ? `[${http.host}]` : http.host}:${http.port}/mcp\n`);
      return { code: 0, close: http.close };
    }
    const serveur = creer();
    await serveur.connect(new StdioServerTransport(stdin, stdout));
    return { code: 0, close: () => serveur.close() };
  } catch (e) {
    stderr.write(`attackscout-mcp : démarrage impossible (${e.code ?? e.name})\n`);
    return { code: 1 };
  }
}
