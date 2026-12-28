import { timingSafeEqual } from "node:crypto";

// L’authentification HTTP couvre aussi les pages d’aperçu et leurs ressources.
// Le jeton d’écriture et le contrôle d’origine restent exigés par l’API auteur.
export function accesAtelier(motDePasse) {
  if (typeof motDePasse !== "string" || motDePasse.trim().length < 16) {
    throw new Error("Définissez MOT_DE_PASSE_ATELIER avec au moins 16 caractères avant de lancer l’atelier.");
  }
  const attendu = Buffer.from("Basic " + Buffer.from("auteur:" + motDePasse).toString("base64"));
  return (req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    });
    const fourni = Buffer.from(req.get("Authorization") ?? "");
    if (fourni.length !== attendu.length || !timingSafeEqual(fourni, attendu)) {
      return res.set("WWW-Authenticate", 'Basic realm="Atelier local", charset="UTF-8"')
        .status(401).send("Accès réservé à l’auteur.");
    }
    next();
  };
}
