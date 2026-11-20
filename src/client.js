// Un seul appel d'API par demande : POST /api/v1/public/scans. Jamais de télémétrie.

export const DEFAULT_API_URL = "https://attackscout.com";
export const DEFAULT_TIMEOUT_MS = 90_000;

const CLE_VALIDE = /^[\x21-\x7e]+$/;

/** Clé utilisable dans un en-tête (ASCII imprimable sans espace). */
export const cleUtilisable = (cle) => typeof cle === "string" && CLE_VALIDE.test(cle);

function secondesRetryAfter(valeur) {
  if (valeur === null || !/^\d{1,7}$/.test(valeur.trim())) return undefined;
  return Number(valeur.trim());
}

function masquer(texte, cle) {
  return texte.split(cle).join("[clé masquée]");
}

/**
 * Lance (ou relit du cache de 24 h) l'audit public d'un domaine.
 * Retour : { ok: true, scan } ou { ok: false, kind, ... } avec kind parmi
 * invalid_key, unauthorized, scope, excluded, forbidden, invalid_domain, rate_limit,
 * timeout, network, server, bad_response.
 * La clé ne figure jamais dans le retour.
 */
export async function auditerDomaine({ apiKey, apiUrl, domain, timeoutMs, version, fetchImpl = fetch }) {
  if (!cleUtilisable(apiKey)) return { ok: false, kind: "invalid_key" };
  let reponse;
  try {
    reponse = await fetchImpl(new URL("/api/v1/public/scans", apiUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": `AttackScout-MCP/${version}`,
      },
      body: JSON.stringify({ domain }),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (erreur) {
    return { ok: false, kind: erreur?.name === "TimeoutError" || erreur?.name === "AbortError" ? "timeout" : "network" };
  }
  let corps;
  try {
    corps = await reponse.json();
  } catch {
    corps = undefined;
  }
  const code = typeof corps?.error?.code === "string" ? masquer(corps.error.code, apiKey) : "";
  if (reponse.ok) {
    if (corps === null || typeof corps !== "object" || !Array.isArray(corps.findings)) return { ok: false, kind: "bad_response" };
    return { ok: true, scan: corps };
  }
  const { status } = reponse;
  if (status === 401) return { ok: false, kind: "unauthorized", code };
  if (status === 403) {
    if (code === "insufficient_scope") return { ok: false, kind: "scope", code };
    if (code === "domain_excluded") return { ok: false, kind: "excluded", code };
    return { ok: false, kind: "forbidden", code };
  }
  if (status === 422) return { ok: false, kind: "invalid_domain", code };
  if (status === 429) {
    return { ok: false, kind: "rate_limit", code, retryAfter: secondesRetryAfter(reponse.headers.get("Retry-After")) };
  }
  return { ok: false, kind: "server", status, code };
}
