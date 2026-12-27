import { describe, test, expect } from "vitest";
import { scenario } from "../data/scenario.js";

describe("contrat de scénario", () => {
  test("chaque objet propose des détails d'ambiance approuvés", () => {
    for (const [id, objet] of Object.entries(scenario.objets)) {
      expect(Object.keys(objet.observations ?? {}), id).toHaveLength(2);
      expect(Object.values(objet.observations).every((texte) => typeof texte === "string" && texte.length > 15), id).toBe(true);
    }
    expect(scenario.objets.plante_fanee.limites.date).toContain("depuis quand");
    expect(scenario.objets.plante_fanee.description).not.toContain("ces derniers jours");
  });

  test("déclare les conditions d'action comme un contrat secret et vide pour l'enquête actuelle", () => {
    expect(scenario.conditionsActions).toEqual({});
  });

  test("associe une illustration publique à chaque zone explorée", () => {
    expect(Object.values(scenario.zones).map((zone) => zone.illustration)).toEqual([
      "/images/nord.jpeg",
      "/images/nord-est.jpeg",
      "/images/est.jpeg",
      "/images/sud-est.jpeg",
      "/images/sud.jpeg",
      "/images/sud-ouest.jpeg",
      "/images/ouest.jpeg",
      "/images/nord-ouest.jpeg",
    ]);
  });

  test("propose les documents de la corbeille parmi les trouvailles sud-est", () => {
    expect(scenario.zones.SE.nom).toBe("corbeille à papier");
    expect(scenario.zones.SE.objetsCaches).toEqual(
      expect.arrayContaining(["brochure_vente_appartement", "courrier_syndic_dechire"]),
    );
    expect(scenario.objets.brochure_vente_appartement.nom).toContain("vente de l'appartement");
    expect(scenario.objets.courrier_syndic_dechire.nom).toContain("syndic");
  });
});

test("les limites des indices sont identiques dans les deux versions d’Hélène", async () => {
  const { default: helene } = await import("../data/enquetes/helene/scenario.json");
  for (const id of ["agenda", "telephone", "distinction", "mot_manuscrit", "plaquette_somniferes", "theiere", "plante_fanee"]) {
    expect(helene.objets[id].limites, id).toBeDefined();
    expect(helene.objets[id].limites).toEqual(scenario.objets[id].limites);
  }
});
