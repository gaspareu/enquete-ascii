import { expect, test } from "vitest";
import { creerEnqueteVide, completerPourAffichage, retirerObjet } from "../editeur/state.js";
import { modifierPlan, liensZone } from "../editeur/plan.js";
import { preparerDemandeGeneration } from "../editeur/generation.js";

const classique = { ...creerEnqueteVide("Musée"), extension: { libre: true }, statut: "prete" };
const taille = { action: "taille", colonnes: 4, lignes: 6 };
const coin = { x: 3, y: 5 };

test("convertit à la première mutation, préserve les extensions et échange sans changer les liens", () => {
  expect(modifierPlan(classique, { ...taille, colonnes: 3, lignes: 3 })).toBe(classique);
  const source = { ...classique, hooksHistoire: [{ apres: "fouiller:N" }] };
  const libre = modifierPlan(source, taille);
  expect(libre).toMatchObject({ schemaVersion: 2, statut: "brouillon", extension: source.extension });
  expect(libre.personnage).toBeUndefined();
  expect(libre.personnages.personnage.id).toBeUndefined();
  expect(source.schemaVersion).toBe(1);
  const place = modifierPlan(libre, { action: "deplacer", depuis: { x: 1, y: 0 }, ...coin });
  const echange = modifierPlan(place, { action: "deplacer", depuis: coin, x: 1, y: 1 });
  expect(echange.plan.placements).toContainEqual({ ...coin, type: "personnage", reference: "personnage" });
  expect(echange.plan.placements).toContainEqual({ x: 1, y: 1, type: "zone", reference: "N" });
  expect(echange.hooksHistoire).toEqual(source.hooksHistoire);
  expect(() => modifierPlan(echange, { ...taille, lignes: 5 })).toThrow(/déplacer/i);
  expect(preparerDemandeGeneration({ ...echange, personnages: { camille: { nom: "Camille" } } }, "N", 1, "").contexte.personnage).toBe("Camille");
});

test("refuse les collisions, doublons et coordonnées impossibles", () => {
  const libre = modifierPlan(classique, taille);
  for (const colonnes of [0, 1.5, 65]) expect(() => modifierPlan(libre, { ...taille, colonnes })).toThrow();
  for (const cible of [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 6 }, { ...coin, type: "personnage" }]) {
    expect(() => modifierPlan(libre, { action: "placer", type: "zone", ...cible })).toThrow();
  }
  expect(modifierPlan(libre, { ...taille, lignes: 64 }).plan.lignes).toBe(64);
});

test("permet remise en place et suppression des zones sans liens, sans confondre objet et zone", () => {
  const ajout = modifierPlan(modifierPlan(classique, taille), { action: "placer", type: "zone", ...coin });
  const { reference } = ajout.plan.placements.at(-1);
  const reserve = modifierPlan(ajout, { action: "retirer", ...coin });
  expect(modifierPlan(reserve, { action: "placer", type: "zone", reference, ...coin })).toEqual(ajout);
  expect(modifierPlan(reserve, { action: "supprimer", reference }).zones).toEqual(classique.zones);
  const geste = "fouiller:" + reference;
  for (const liens of [
    { zones: { ...reserve.zones, [reference]: { objetsCaches: ["cle"] } } },
    { conditionsActions: { "examiner:cle": { requiertTous: [geste] } } },
    { hooksHistoire: [{ apres: geste }] }, { hooksHistoire: [{ destinataire: { sceneId: "zone:" + reference } }] },
    { contextesScenes: { ["zone:" + reference]: { exploration: ["fait"] } } },
  ]) {
    const liee = { ...reserve, ...liens };
    expect(liensZone(liee, reference).length).toBeGreaterThan(0);
    expect(() => modifierPlan(liee, { action: "supprimer", reference })).toThrow();
  }
  const copie = retirerObjet(completerPourAffichage({ ...reserve, conditionsActions: { [geste]: { requiertTous: [] } } }), reference);
  expect(copie.conditionsActions[geste]).toBeDefined();
  expect(copie.personnage).toBeUndefined();
  expect(copie.zones).toEqual(ajout.zones);
});

test("génère dans une zone libre et refuse les références invalides", async () => {
  const { validerDemandeGeneration } = await import("../server/generation-objets.js");
  const { ajouterObjetsGeneres } = await import("../editeur/state.js");
  const source = modifierPlan(modifierPlan(classique, taille), { action: "placer", type: "zone", ...coin });
  const demande = preparerDemandeGeneration(source, "zone", 1, "");
  expect(validerDemandeGeneration(demande).ok).toBe(true);
  for (const direction of ["constructor", "prototype", "../zone", ["cle"]]) {
    expect(validerDemandeGeneration({ ...demande, direction }).ok).toBe(false);
  }
  const objets = [{ nom: "Clé", description: "Une clé.", observations: ["Petite", "Froide"], ramassable: true }];
  expect(ajouterObjetsGeneres(source, "zone", objets).zones.zone.objetsCaches).toEqual(["cle"]);
  expect(() => ajouterObjetsGeneres(source, "introuvable", objets)).toThrow();
});
