// Ne consolider que des événements issus de verifierRecus. Le contenu signé
// reste lisible par le joueur et ne doit inclure aucune condition privée.
import { deriverFlagsVisibles } from "./etat.js";
import { creerRecu, verifierRecus } from "./progression.js";

export function nombreExamens(evenements, cible) {
  return evenements.reduce((n, e) => e.type === "examiner" && e.cible === cible
    ? n + (e.repetitions ?? 1) : n, 0);
}

function resumer(scenario, evenements) {
  const retenus = new Set(), derniers = new Map(), comptes = new Map();
  let nbVisibles = 0;
  for (const [i, e] of evenements.entries()) {
    const cle = e.type + ":" + e.cible;
    // Le premier geste établit les droits. Le dernier préserve les effets
    // conditionnels devenus accessibles et l'interaction la plus récente.
    if (!derniers.has(cle)) retenus.add(i);
    derniers.set(cle, i);
    if (e.type === "fouiller") continue; // Une fouille ne déclenche aucun flag.
    const visibles = deriverFlagsVisibles(scenario, evenements.slice(0, i + 1)).length;
    if (visibles > nbVisibles) retenus.add(i);
    nbVisibles = visibles;
  }
  for (const index of derniers.values()) retenus.add(index);
  const resultat = [];
  for (const [i, e] of evenements.entries()) {
    if (e.type !== "examiner") {
      if (retenus.has(i)) resultat.push(e);
      continue;
    }
    const repetitions = (comptes.get(e.cible) ?? 0) + (e.repetitions ?? 1);
    if (retenus.has(i)) resultat.push({ ...e, repetitions });
    comptes.set(e.cible, retenus.has(i) ? 0 : repetitions);
  }
  return resultat;
}

export function consolider(secret, scenario, verification) {
  const { partie, scenarioId, revision, evenements } = verification;
  // Une fouille porte deux fois la même clé. La table signée ne stocke
  // chaque zone visitée qu’une fois, sans déplacer les gestes dans le récit.
  const indices = new Map();
  const gestes = resumer(scenario, evenements).map(geste => {
    if (geste.type !== "fouiller" || geste.contexte.type !== "zone" ||
        geste.contexte.id !== geste.cible) return geste;
    if (!indices.has(geste.cible)) indices.set(geste.cible, indices.size);
    return indices.get(geste.cible);
  });
  const evenement = {
    type: "point", cible: "reprise", contexte: evenements.at(-1).contexte,
    gestes, zonesFouillees: [...indices.keys()], origine: verification.precedent,
  };
  const point = creerRecu(secret, { partie, scenarioId, revision, sequence: 1, precedent: null, evenement });
  return verifierRecus(secret, ["p." + point], verification);
}
