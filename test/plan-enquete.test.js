import { describe, expect, test } from "vitest";
import helene from "../data/enquetes/helene/scenario.json" with { type: "json" };
import { normaliserPlan } from "../server/plan-enquete.js";

const personnage = { type: "personnage", reference: "camille", x: 3, y: 5 };
const zone = { type: "zone", reference: "bureau", x: 1, y: 0 };
const plan = { colonnes: 4, lignes: 6, placements: [personnage, zone] };
const exemple = {
  schemaVersion: 2, id: "musee", statut: "prete", plan,
  personnages: { camille: { nom: "Camille" } },
  zones: { bureau: { nom: "Bureau", objetsCaches: [] } },
};

describe("adaptation historique", () => {
  test("recompose Hélène sans perte, sans mutation et avec le même identifiant que le moteur", () => {
    const source = structuredClone(helene);
    const resultat = normaliserPlan(source);
    expect(source).toEqual(helene);
    const { personnage, ...reste } = helene;
    expect(resultat).toEqual({
      ...reste, schemaVersion: 2, personnages: { laurent: personnage },
      plan: { colonnes: 3, lignes: 3, placements:
        ["NO", "N", "NE", "O", "laurent", "E", "SO", "S", "SE"].map((reference, i) => ({
          type: i === 4 ? "personnage" : "zone", reference, x: i % 3, y: Math.floor(i / 3),
        })) },
    });
    expect(normaliserPlan(source)).toEqual(resultat);
    expect(normaliserPlan(resultat)).toEqual(resultat);
  });

  test("garde les liens de l’auteur après déplacement et relecture JSON", () => {
    const source = {
      ...helene, id: "musee", personnage: { ...helene.personnage, id: "camille" },
      hooksHistoire: [{ apres: "fouiller:N", destinataire: { sceneId: "personnage:camille" } }],
      contextesScenes: { "zone:N": { exploration: [] } }, extension: { libre: true },
    };
    const convertie = normaliserPlan(source);
    const placements = convertie.plan.placements.map(p => p.reference === "N" ? { ...p, x: 3, y: 5 } : p);
    const deplacee = { ...convertie, plan: { ...plan, placements } };
    const relue = normaliserPlan(JSON.parse(JSON.stringify(deplacee)));
    const { personnage, ...reste } = source;
    expect(relue).toEqual({ ...reste, schemaVersion: 2, personnages: { camille: helene.personnage }, plan: deplacee.plan });
    expect(relue.plan.placements[4].reference).toBe(personnage.id);
  });

  test("ne crée pas de contenu dans un brouillon incomplet", () => {
    const resultat = normaliserPlan({ schemaVersion: 1, statut: "brouillon", zones: { SE: {} } });
    expect(resultat.personnages).toEqual({});
    expect(resultat.plan.placements).toEqual([{ type: "zone", reference: "SE", x: 2, y: 2 }]);
  });
});

describe("structure du plan", () => {
  test("accepte les trous, le personnage excentré et une zone sans objet", () => {
    expect(normaliserPlan(exemple)).toEqual(exemple);
  });

  test("identifie par type et référence, même à la limite du plan", () => {
    const commun = { ...exemple, zones: { camille: {} }, plan: {
      colonnes: 64, lignes: 1, placements: [{ ...personnage, y: 0 }, { ...zone, reference: "camille", x: 63 }],
    } };
    expect(normaliserPlan(commun)).toEqual(commun);
  });

  test.each([
    { schemaVersion: 3 }, { schemaVersion: "2" }, { schemaVersion: 1 }, { personnage: {} },
    { personnages: { camille: { id: "camille" } } }, { personnages: { camille: {}, ada: {} } },
    { personnages: null }, { zones: [] }, { zones: { bureau: null } }, { plan: null },
    { zones: { bureau: {}, "zone:O": {} } }, { plan: { ...plan, placements: {} } },
  ])("refuse un contrat invalide %j", changements => {
    expect(() => normaliserPlan({ ...exemple, ...changements })).toThrow();
  });

  test.each([0, -1, 65, 1.5, "2", null])("refuse la dimension %j sur chaque axe", dimension => {
    for (const axe of ["colonnes", "lignes"]) {
      expect(() => normaliserPlan({ ...exemple, plan: { ...plan, [axe]: dimension } })).toThrow(axe);
    }
  });

  test.each([
    { x: -1 }, { x: 4 }, { y: 6 }, { y: -1 }, { y: 0.5 }, { x: "0" },
    { type: "passage" }, { reference: "inconnue" }, { reference: "constructor" },
    { reference: ["bureau"] }, { nom: "copie" }, { x: 3, y: 5 },
  ])("refuse le placement incohérent même en brouillon %j", changements => {
    const placements = [personnage, { ...zone, ...changements }];
    expect(() => normaliserPlan({ ...exemple, statut: "brouillon", plan: { ...plan, placements } })).toThrow();
  });

  test("refuse deux placements de la même entité", () => {
    const placements = [...plan.placements, { ...zone, x: 2 }];
    expect(() => normaliserPlan({ ...exemple, plan: { ...plan, placements } })).toThrow();
  });

  test.each([
    { personnages: {}, plan: { ...plan, placements: [zone] } },
    { plan: { ...plan, placements: [personnage] } },
    { plan: { ...plan, placements: [zone] } },
  ])("tolère un plan incomplet uniquement en brouillon %j", changements => {
    const incomplet = { ...exemple, ...changements };
    expect(() => normaliserPlan(incomplet)).toThrow();
    const brouillon = { ...incomplet, statut: "brouillon" };
    expect(normaliserPlan(brouillon)).toEqual(brouillon);
  });
});

test("refuse les statuts inconnus et les directions manquantes en schéma 1 prêt", () => {
  const { NO, ...zones } = helene.zones;
  expect(() => normaliserPlan({ ...helene, zones })).toThrow();
  expect(() => normaliserPlan({ ...exemple, statut: "inconnu" })).toThrow();
});
