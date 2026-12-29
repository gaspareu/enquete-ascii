// Reçus HMAC chaînés : le navigateur les conserve sans pouvoir ajouter, modifier
// ou réordonner un événement de progression. La clé est privée et persistante.

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const VERSION_RECU = 1;
export const MAX_RECUS = 100;
export const MAX_TAILLE_RECU = 4096;
export const MAX_TAILLE_POINT = 72_000;

function encoder(valeur) {
  return Buffer.from(JSON.stringify(valeur)).toString("base64url");
}

function decoder(texte) {
  return JSON.parse(Buffer.from(texte, "base64url").toString("utf8"));
}

function signer(secret, payload) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function signatureValide(secret, payload, signature) {
  const attendue = Buffer.from(signer(secret, payload));
  const recue = Buffer.from(signature);
  return attendue.length === recue.length && timingSafeEqual(attendue, recue);
}

function estContexte(contexte, personnageId = "laurent") {
  return (
    contexte &&
    typeof contexte === "object" &&
    ((contexte.type === "zone" && typeof contexte.id === "string") ||
      (contexte.type === "personnage" && contexte.id === personnageId))
  );
}

function estEvenement(evenement, personnageId = "laurent") {
  return (
    evenement &&
    typeof evenement === "object" &&
    typeof evenement.type === "string" &&
    typeof evenement.cible === "string" &&
    evenement.cible.length > 0 &&
    evenement.cible.length <= 200 &&
    estContexte(evenement.contexte, personnageId)
  );
}

export function empreinteRecu(recu) {
  return createHash("sha256").update(recu).digest("base64url");
}

export function creerRecu(
  secret,
  { partie, sequence, precedent, evenement, version = VERSION_RECU, scenarioId, revision },
) {
  if ((scenarioId === undefined) !== (revision === undefined)) {
    throw new TypeError("L'identifiant et la révision doivent être fournis ensemble.");
  }
  const contenu = { version, partie, sequence, precedent, evenement };
  if (scenarioId !== undefined) {
    contenu.scenarioId = scenarioId;
    contenu.revision = revision;
  }
  const payload = encoder(contenu);
  return `${payload}.${signer(secret, payload)}`;
}

function lireRecu(secret, recu, personnageId) {
  if (typeof recu !== "string" || recu.length === 0 || recu.length > MAX_TAILLE_POINT) return null;
  const segments = recu.split(".");
  if (segments.length !== 2 || !signatureValide(secret, segments[0], segments[1])) return null;
  try {
    const contenu = decoder(segments[0]);
    if (
      contenu?.version !== VERSION_RECU ||
      typeof contenu.partie !== "string" ||
      contenu.partie.length < 1 ||
      contenu.partie.length > 100 ||
      !Number.isInteger(contenu.sequence) ||
      contenu.sequence < 1 ||
      (contenu.precedent !== null && typeof contenu.precedent !== "string") ||
      !estEvenement(contenu.evenement, personnageId) ||
      ((contenu.scenarioId !== undefined || contenu.revision !== undefined) &&
        (typeof contenu.scenarioId !== "string" || !contenu.scenarioId || contenu.scenarioId.length > 100 ||
          typeof contenu.revision !== "string" || !contenu.revision || contenu.revision.length > 200))
    ) return null;
    return contenu;
  } catch {
    return null;
  }
}

// Anciennes sauvegardes : tous les gestes sont des objets. Les nouveaux
// points peuvent aussi référencer une zone par indice après authentification.
function lireGestes(point, personnageId) {
  const { gestes, zonesFouillees = [] } = point;
  if (!Array.isArray(zonesFouillees) || zonesFouillees.length > 500 ||
      !zonesFouillees.every(id => typeof id === "string" && id.length > 0 && id.length <= 64) ||
      !Array.isArray(gestes) || !gestes.length || gestes.length > 512 + 2 * zonesFouillees.length) return null;
  const resultat = [];
  const visites = new Uint8Array(zonesFouillees.length);
  let complets = 0;
  for (const geste of gestes) {
    if (Number.isInteger(geste)) {
      if (geste < 0 || geste >= visites.length || visites[geste] >= 2) return null;
      visites[geste]++;
      const id = zonesFouillees[geste];
      resultat.push({ type: "fouiller", cible: id, contexte: { type: "zone", id } });
    } else {
      complets++;
      if (complets > 512 || !estEvenement(geste, personnageId) || geste.type === "point" ||
          (geste.repetitions !== undefined && (!Number.isSafeInteger(geste.repetitions) || geste.repetitions < 1))) return null;
      resultat.push(geste);
    }
  }
  return resultat;
}

export function verifierRecus(secret, recus, { scenarioId, revision, personnageId = "laurent" } = {}) {
  if (!Array.isArray(recus) || recus.length > MAX_RECUS) return { ok: false };
  if ((scenarioId === undefined) !== (revision === undefined)) return { ok: false };
  let partie = null;
  let precedent = null;
  const vus = new Set();
  const evenements = [];

  for (let index = 0; index < recus.length; index += 1) {
    const recu = recus[index];
    if (vus.has(recu)) return { ok: false };
    vus.add(recu);
    const point = typeof recu === "string" && recu.startsWith("p.");
    if (point && recu.length > MAX_TAILLE_POINT) return { ok: false };
    const contenu = lireRecu(secret, point ? recu.slice(2) : recu, personnageId);
    if (
      !contenu ||
      contenu.sequence !== index + 1 ||
      (partie !== null && contenu.partie !== partie) ||
      contenu.scenarioId !== scenarioId ||
      contenu.revision !== revision ||
      contenu.precedent !== precedent
    ) return { ok: false };
    partie = contenu.partie;
    precedent = empreinteRecu(recu);
    const action = contenu.evenement;
    if (point !== (action.type === "point")) return { ok: false };
    if (point) {
      if (index !== 0) return { ok: false };
      const gestes = lireGestes(action, personnageId);
      if (!gestes) return { ok: false };
      evenements.push(...gestes);
    } else {
      if (recu.length > MAX_TAILLE_RECU) return { ok: false };
      evenements.push(action);
    }
  }

  return { ok: true, partie, precedent, recus: [...recus], evenements, scenarioId, revision, personnageId };
}

export function emettreRecu(secret, verification, evenement) {
  if (!verification?.ok || !estEvenement(evenement, verification.personnageId)) throw new TypeError("Événement invalide.");
  return creerRecu(secret, {
    partie: verification.partie ?? randomUUID(),
    sequence: verification.recus.length + 1,
    precedent: verification.precedent,
    evenement,
    scenarioId: verification.scenarioId,
    revision: verification.revision,
  });
}
