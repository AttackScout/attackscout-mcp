import { TEXTES, lienTarifs } from "./textes.js";

/** Familles de contrôles de chaque outil (champ family des constats). null : toutes. */
export const THEMES = {
  domain: null,
  ssl: ["web"],
  dns: ["domain"],
  email: ["email"],
};

const ORDRE = { blocking: 0, critical: 1, high: 2, medium: 3, low: 4, info: 5 };
const rang = (severite) => ORDRE[severite] ?? 6;

const texteDetails = (details) =>
  Object.entries(details ?? {})
    .map(([cle, valeur]) => `${cle}=${valeur}`)
    .join(", ");

/**
 * Filtre le résultat de l'audit complet par thème et prépare la sortie :
 * markdown lisible (text) et contenu structuré (structured). Aucun appel réseau.
 */
export function rendreResultat({ theme, scan, lang }) {
  const t = TEXTES[lang];
  const familles = THEMES[theme];
  const tous = scan.findings.filter((f) => !f.superseded);
  const retenus = familles === null ? tous : tous.filter((f) => familles.includes(f.family));
  const aCorriger = retenus
    .filter((f) => f.status === "fail")
    .sort((a, b) => rang(a.severity) - rang(b.severity) || a.id.localeCompare(b.id, "en", { numeric: true }));
  const reussis = retenus.filter((f) => f.status === "pass").length;
  const nonVerifiables = retenus.filter((f) => f.status === "unverifiable").length;
  const ids = new Set(retenus.map((f) => f.id));
  const echeances = (scan.deadlines ?? []).filter((d) => familles === null || ids.has(d.control));
  const correctifsDns = familles === null ? [] : (scan.dnsFixes ?? []).filter((c) => ids.has(c.control));
  const note = scan.grade ? scan.grade : null;
  const tarifs = lienTarifs(lang);

  const structured = {
    domain: scan.domain,
    theme,
    grade: note,
    partial: note === null,
    coverage: scan.coverage ?? null,
    cached: scan.cached === true,
    resultId: scan.id ?? null,
    counts: { passed: reussis, toFix: aCorriger.length, unverifiable: nonVerifiables },
    issues: aCorriger.map((f) => ({ id: f.id, family: f.family, severity: f.severity ?? null, code: f.code, details: f.details ?? {} })),
    deadlines: echeances.map((d) => ({ date: d.date, control: d.control, code: d.code, urgency: d.urgency, details: d.details ?? {} })),
    ...(familles === null ? { fixesToA: scan.fixesToA ?? [] } : { dnsFixes: correctifsDns }),
    subscribeUrl: tarifs,
  };

  const lignes = [`# ${t.themeNames[theme]} : ${scan.domain}`, ""];
  if (familles === null) {
    lignes.push(`**${t.grade} : ${note ?? t.partial}**${scan.coverage ? ` (${t.coverage(scan.coverage.verified, scan.coverage.total)})` : ""}`);
  } else {
    lignes.push(`${t.grade} (${t.themeNames.domain.toLowerCase()}) : ${note ?? t.partial}`);
  }
  lignes.push(t.counts(reussis, aCorriger.length, nonVerifiables));
  if (scan.cached) lignes.push(t.cached(scan.nextAuditAt ? scan.nextAuditAt.slice(0, 10) : ""));
  lignes.push("", `## ${t.toFix}`, "");
  if (retenus.length === 0) lignes.push(t.noCheck);
  else if (aCorriger.length === 0) lignes.push(t.nothingToFix);
  for (const f of aCorriger) {
    const details = texteDetails(f.details);
    lignes.push(`- **${f.id}** [${f.severity ?? "info"}] \`${f.code}\`${details ? ` (${details})` : ""}`);
  }
  if (familles === null && structured.fixesToA.length > 0) {
    lignes.push("", `## ${t.path}`, "", ...structured.fixesToA.map((c) => `- ${c}`));
  }
  if (correctifsDns.length > 0) {
    lignes.push("", `## ${t.dnsFixes}`, "");
    for (const c of correctifsDns) lignes.push(`- \`${c.type} ${c.name}\` : \`${c.value}\` (TTL ${c.ttl})`);
  }
  if (echeances.length > 0) {
    lignes.push("", `## ${t.deadlines}`, "");
    for (const d of echeances) lignes.push(`- ${String(d.date).slice(0, 10)} : ${d.control} \`${d.code}\` (${d.urgency})`);
  }
  lignes.push("", `${t.resultId} : ${scan.id}`, "", `_${t.sourceNote}_`, "", t.subscribe(tarifs));
  return { text: lignes.join("\n"), structured };
}
