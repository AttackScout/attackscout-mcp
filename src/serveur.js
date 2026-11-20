import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DEFAULT_API_URL, DEFAULT_TIMEOUT_MS, auditerDomaine } from "./client.js";
import { normaliserDomaine } from "./domaine.js";
import { rendreResultat } from "./format.js";
import { TEXTES, lienCle } from "./textes.js";

export const NOM = "attackscout-mcp";

const OUTILS = [
  { name: "check_domain", theme: "domain", description: "toolDomain" },
  { name: "check_ssl", theme: "ssl", description: "toolSsl" },
  { name: "check_dns", theme: "dns", description: "toolDns" },
  { name: "check_email", theme: "email", description: "toolEmail" },
];

const erreur = (text) => ({ isError: true, content: [{ type: "text", text }] });

function messageErreur(t, resultat, domain, timeoutMs) {
  switch (resultat.kind) {
    case "invalid_key":
      return t.keyInvalid(lienCle());
    case "unauthorized":
      return t.unauthorized(lienCle());
    case "scope":
      return t.scope(lienCle());
    case "excluded":
      return t.excluded(domain);
    case "forbidden":
      return t.forbidden;
    case "invalid_domain":
      return t.invalidDomainApi(domain);
    case "rate_limit":
      return t.rate(resultat.retryAfter);
    case "timeout":
      return t.timeout(Math.round(timeoutMs / 1000));
    case "network":
      return t.network;
    case "server":
      return t.server(resultat.status);
    default:
      return t.badResponse;
  }
}

/**
 * Crée le serveur MCP. Options : apiKey (lue par l'appelant dans ATTACKSCOUT_API_KEY),
 * apiUrl, timeoutMs, lang (en, fr), version, fetchImpl. La clé n'est jamais renvoyée ni journalisée.
 */
export function creerServeur({ apiKey, apiUrl = DEFAULT_API_URL, timeoutMs = DEFAULT_TIMEOUT_MS, lang = "en", version, fetchImpl }) {
  const t = TEXTES[lang];
  const serveur = new McpServer({ name: NOM, version });
  for (const outil of OUTILS) {
    serveur.registerTool(
      outil.name,
      {
        title: t.themeNames[outil.theme],
        description: t[outil.description],
        inputSchema: { domain: z.string().max(2048).describe(t.paramDomain) },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      },
      async ({ domain: saisi }) => {
        const normalise = normaliserDomaine(saisi);
        if (normalise.error) return erreur(t.inputs[normalise.error]);
        if (!apiKey) return erreur(t.keyMissing(lienCle(), t.keyConfig));
        const resultat = await auditerDomaine({ apiKey, apiUrl, domain: normalise.domain, timeoutMs, version, fetchImpl });
        if (!resultat.ok) return erreur(messageErreur(t, resultat, normalise.domain, timeoutMs));
        const { text, structured } = rendreResultat({ theme: outil.theme, scan: resultat.scan, lang });
        return { content: [{ type: "text", text }], structuredContent: structured };
      },
    );
  }
  return serveur;
}
