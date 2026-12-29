import { normaliserPlan, MAX_AXE } from "./contrat-plan.js";
import { identifiantLibre } from "./conditions.js";
import { creerEnqueteVide } from "./state.js";

export function liensZone(enquete, reference) {
  const scene = "zone:" + reference;
  const fouille = "fouiller:" + reference;
  const liens = [...(enquete.zones[reference].objetsCaches ?? [])].map(id => "objet " + id);
  for (const [action, condition] of Object.entries(enquete.conditionsActions ?? {})) {
    if (action === fouille || condition.requiertTous?.includes(fouille)) liens.push("verrou " + action);
  }
  for (const hook of enquete.hooksHistoire ?? []) {
    if (hook.apres === fouille || hook.destinataire?.sceneId === scene) liens.push("hook " + hook.id);
  }
  if (Object.values(enquete.contextesScenes?.[scene] ?? {}).some(ids => ids.length)) liens.push("contexte " + scene);
  return liens;
}

export function horsGrille({ x, y }, { colonnes, lignes }) {
  return x >= colonnes || y >= lignes;
}

export function occupant(plan, position) {
  return plan.placements.find(p => p.x === position?.x && p.y === position?.y);
}

export function modifierPlan(source, operation) {
  const enquete = normaliserPlan(source);
  const { plan, zones, personnages } = enquete;
  const { action, type, reference, x, y, colonnes, lignes } = operation;
  const cible = occupant(plan, operation);
  const defauts = creerEnqueteVide("", source.id);
  function resultat(placements, changements = {}) {
    return normaliserPlan({ ...enquete, statut: "brouillon", plan: { ...plan, placements }, ...changements });
  }
  if (action === "taille") {
    if (colonnes === plan.colonnes && lignes === plan.lignes) return source;
    if (![colonnes, lignes].every(n => Number.isInteger(n) && n >= 1 && n <= MAX_AXE)) {
      throw new Error("Choisissez des dimensions entières de 1 à " + MAX_AXE + ".");
    }
    if (plan.placements.some(p => horsGrille(p, operation))) {
      throw new Error("Veuillez déplacer ou retirer les cases signalées avant de réduire le plan.");
    }
    return resultat(plan.placements, { plan: { ...plan, colonnes, lignes } });
  }
  if (action === "deplacer") {
    const origine = occupant(plan, operation.depuis);
    if (!origine) throw new Error("Sélectionnez une case occupée.");
    if (origine === cible) return source;
    return resultat(plan.placements.map(p => p === origine ? { ...p, x, y }
      : p === cible ? { ...p, x: origine.x, y: origine.y } : p));
  }
  if (action === "retirer" && cible) return resultat(plan.placements.filter(p => p !== cible));
  if (action === "placer") {
    if (cible) throw new Error("Choisissez une case libre.");
    const changements = {};
    let id = reference;
    if (!id && type === "zone") {
      id = identifiantLibre("zone", Object.keys(zones));
      changements.zones = { ...zones, [id]: defauts.zones.N };
    }
    if (!id && type === "personnage") {
      const { id: cle, ...fiche } = defauts.personnage;
      id = Object.keys(personnages)[0] ?? cle;
      if (!personnages[id]) changements.personnages = { [id]: fiche };
    }
    return resultat([...plan.placements, { type, reference: id, x, y }], changements);
  }
  if (action === "supprimer" && Object.hasOwn(zones, reference)) {
    if (plan.placements.some(p => p.type === "zone" && p.reference === reference)) throw new Error("Retirez la zone du plan.");
    const liens = liensZone(enquete, reference);
    if (liens.length) throw new Error("Déplacez les objets et corrigez les liens avant suppression — " + liens.join(", "));
    const changements = { zones: { ...zones } };
    delete changements.zones[reference];
    if (enquete.contextesScenes) {
      changements.contextesScenes = { ...enquete.contextesScenes };
      delete changements.contextesScenes["zone:" + reference];
    }
    return resultat(plan.placements, changements);
  }
  throw new Error("Action de plan impossible.");
}
