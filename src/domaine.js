import { domainToASCII } from "node:url";

const SCHEMA = /^([a-z][a-z0-9+.-]*):\/\//;
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const SUFFIXES_LOCAUX = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".invalid", ".example"];

/**
 * Normalise ce que l'agent a saisi en nom de domaine public.
 * Retour : { domain } ou { error } avec error parmi
 * empty, scheme, ip, local, invalid.
 * https://www.exemple.fr/page?x=1 devient exemple.fr.
 */
export function normaliserDomaine(entree) {
  if (typeof entree !== "string") return { error: "empty" };
  let texte = entree.trim().toLowerCase();
  if (texte === "") return { error: "empty" };
  const schema = SCHEMA.exec(texte);
  if (schema) {
    if (schema[1] !== "http" && schema[1] !== "https") return { error: "scheme" };
    texte = texte.slice(schema[0].length);
  }
  texte = texte.split(/[/?#]/, 1)[0];
  if (texte.includes("@")) return { error: "invalid" };
  if (texte.includes(":")) return { error: texte.includes("[") || texte.split(":").length > 2 ? "ip" : "invalid" };
  texte = texte.replace(/\.+$/, "");
  if (/^\d+(\.\d+){0,3}$/.test(texte) || /^0x[0-9a-f]+$/.test(texte)) return { error: "ip" };
  texte = texte.replace(/^www\./, "");
  if (texte === "localhost" || SUFFIXES_LOCAUX.some((suffixe) => texte.endsWith(suffixe))) return { error: "local" };
  const ascii = domainToASCII(texte);
  if (ascii === "" || ascii.length > 253) return { error: "invalid" };
  const labels = ascii.split(".");
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label))) return { error: "invalid" };
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,63}$/.test(tld) && !/^xn--[a-z0-9-]+$/.test(tld)) return { error: "invalid" };
  return { domain: ascii };
}
