import { createServer } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

const LIMITE_CORPS = 1_000_000;
const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "[::1]"]);
const BOUCLE = new Set(["127.0.0.1", "localhost", "::1"]);

const nomHote = (valeur) => {
  try {
    return new URL(`http://${valeur}`).hostname;
  } catch {
    return "";
  }
};

const local = (nom) => HOTES_LOCAUX.has(nom);

function repondre(res, statut, code, message, entetes = {}) {
  res.writeHead(statut, { "Content-Type": "application/json", ...entetes });
  res.end(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }));
}

function lireCorps(req) {
  return new Promise((resolve, reject) => {
    const morceaux = [];
    let taille = 0;
    req.on("data", (morceau) => {
      taille += morceau.length;
      if (taille > LIMITE_CORPS) {
        reject(new Error("too_large"));
        req.destroy();
        return;
      }
      morceaux.push(morceau);
    });
    req.on("end", () => resolve(Buffer.concat(morceaux).toString("utf8")));
    req.on("error", reject);
  });
}

/**
 * Transport Streamable HTTP sans session (un serveur MCP par requête), sur /mcp.
 * Lié à 127.0.0.1 par défaut ; sur une adresse de boucle, les en-têtes Host et Origin
 * doivent aussi être locaux (protection contre le rebond DNS).
 */
export function demarrerHttp({ creer, host = "127.0.0.1", port = 3333 }) {
  const boucle = BOUCLE.has(host);
  const http = createServer(async (req, res) => {
    if (boucle) {
      const origine = req.headers.origin;
      const hoteRefuse = !local(nomHote(req.headers.host ?? ""));
      const origineRefusee = origine !== undefined && !local(nomHote(origine.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")));
      if (hoteRefuse || origineRefusee) return repondre(res, 403, -32000, "Forbidden host or origin");
    }
    if (new URL(req.url, "http://x").pathname !== "/mcp") return repondre(res, 404, -32000, "Not found: use /mcp");
    if (req.method !== "POST") return repondre(res, 405, -32000, "Method not allowed", { Allow: "POST" });
    let corps;
    try {
      corps = JSON.parse(await lireCorps(req));
    } catch (e) {
      return e.message === "too_large" ? repondre(res, 413, -32000, "Body too large") : repondre(res, 400, -32700, "Parse error");
    }
    const serveur = creer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      transport.close();
      serveur.close();
    });
    await serveur.connect(transport);
    await transport.handleRequest(req, res, corps);
  });
  return new Promise((resolve, reject) => {
    http.once("error", reject);
    http.listen(port, host, () => {
      const { port: choisi } = http.address();
      resolve({
        port: choisi,
        host,
        close: () =>
          new Promise((fini) => {
            http.close(() => fini());
            http.closeAllConnections();
          }),
      });
    });
  });
}
