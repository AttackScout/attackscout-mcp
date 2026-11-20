import { describe, expect, it } from "vitest";
import { normaliserDomaine } from "../src/domaine.js";

describe("normaliserDomaine", () => {
  it.each([
    ["exemple.fr", "exemple.fr"],
    ["  EXEMPLE.FR. ", "exemple.fr"],
    ["https://www.exemple.fr/", "exemple.fr"],
    ["http://www.Exemple.fr/page?x=1#a", "exemple.fr"],
    ["www.exemple.fr", "exemple.fr"],
    ["blog.exemple.co.uk", "blog.exemple.co.uk"],
    ["exemple.fr?x=1", "exemple.fr"],
    ["bücher.de", "xn--bcher-kva.de"],
    ["exemple.xn--p1ai", "exemple.xn--p1ai"],
  ])("accepte %s", (entree, attendu) => {
    expect(normaliserDomaine(entree)).toEqual({ domain: attendu });
  });

  it.each([
    [undefined, "empty"],
    [42, "empty"],
    ["   ", "empty"],
    ["ftp://exemple.fr", "scheme"],
    ["file:///etc/passwd", "scheme"],
    ["javascript:alert(1)", "invalid"],
    ["user@exemple.fr", "invalid"],
    ["https://user:pw@exemple.fr", "invalid"],
    ["exemple.fr:8443", "invalid"],
    ["192.168.0.1", "ip"],
    ["8.8.8.8", "ip"],
    ["https://127.0.0.1/", "ip"],
    ["2130706433", "ip"],
    ["0x7f000001", "ip"],
    ["[::1]", "ip"],
    ["::1", "ip"],
    ["http://[2001:db8::1]/", "ip"],
    ["localhost", "local"],
    ["http://localhost:3000", "invalid"],
    ["app.localhost", "local"],
    ["serveur.local", "local"],
    ["db.internal", "local"],
    ["exemple", "invalid"],
    ["-exemple.fr", "invalid"],
    ["exem ple.fr", "invalid"],
    ["exemple.f1", "invalid"],
    ["a..b.fr", "invalid"],
    [`${"a".repeat(64)}.fr`, "invalid"],
    [`${"a.".repeat(130)}fr`, "invalid"],
    ["exemple.123", "invalid"],
    ["https://", "invalid"],
  ])("refuse %s (%s)", (entree, erreur) => {
    expect(normaliserDomaine(entree)).toEqual({ error: erreur });
  });
});
