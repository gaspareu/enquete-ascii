import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

// En local, la clé reste hors du répertoire statique, même après redémarrage.
export function cleProgression(configuration, fichier = new URL("../.cle-progression", import.meta.url)) {
  let valeur = configuration;
  if (!valeur) {
    try {
      writeFileSync(fichier, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
    } catch (erreur) {
      if (erreur.code !== "EEXIST") throw erreur;
    }
    valeur = readFileSync(fichier, "utf8").trim();
  }
  if (!/^[a-f0-9]{64}$/i.test(valeur)) throw new Error("CLE_PROGRESSION exige 64 caractères hexadécimaux.");
  return Buffer.from(valeur, "hex");
}
