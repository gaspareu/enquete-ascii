import { describe, test, expect } from "vitest";
import { executerInteraction } from "../server/interactions.js";
import { creerRecu, empreinteRecu, MAX_RECUS, verifierRecus } from "../server/progression.js";
import { deriverEtat } from "../server/etat.js";

const secret = "secret-interactions";
const scenario = {
  personnage: { id: "laurent", nom: "Laurent" },
  zones: {
    N: { nom: "table", objetsCaches: ["livre", "cle"] },
    S: { nom: "salon", objetsCaches: ["lettre"] },
  },
  objets: {
    livre: { nom: "Livre", description: "Un livre ouvert.", ramassable: false },
    cle: { nom: "Clé", description: "Une clé gravée.", ramassable: true },
    lettre: { nom: "Lettre", apercu: "Une enveloppe fermée.", description: "Une lettre révélatrice.", ramassable: true },
  },
  declencheurs: { "examiner:livre": "livre_lu", "examiner:lettre": "lettre_lue" },
  preconditions: { "examiner:lettre": ["indice"] },
};

const nord = { type: "zone", id: "N" };
const laurent = { type: "personnage", id: "laurent" };
const vide = () => verifierRecus(secret, []);
const fouilleNord = () => verifierRecus(secret, [creerRecu(secret, {
  partie: "partie-fouille", sequence: 1, precedent: null,
  evenement: { type: "fouiller", cible: "N", contexte: nord },
})]);

function chainePleine() {
  let precedent = null;
  return Array.from({ length: MAX_RECUS }, (_v, index) => {
    const recu = creerRecu(secret, {
      partie: "partie-pleine",
      sequence: index + 1,
      precedent,
      evenement: index === 0
        ? { type: "fouiller", cible: "N", contexte: nord }
        : { type: "examiner", cible: "livre", contexte: nord },
    });
    precedent = empreinteRecu(recu);
    return recu;
  });
}

describe("executerInteraction", () => {
  test("refuse une cible hors zone sans produire de reçu ni de révélation", () => {
    const resultat = executerInteraction({
      scenario,
      secret,
      verification: vide(),
      contexte: nord,
      intention: { action: "examiner", cible: "lettre" },
    });

    expect(resultat).toEqual({ ok: false, code: "CIBLE_HORS_PORTEE" });
  });

  test("examine un objet autorisé, signe l'action et renvoie le sac dérivé", () => {
    const resultat = executerInteraction({
      scenario,
      secret,
      verification: fouilleNord(),
      contexte: nord,
      intention: { action: "examiner", cible: "livre" },
    });

    expect(resultat.ok).toBe(true);
    expect(resultat.narration).toBe("Un livre ouvert.");
    expect(resultat.recus).toHaveLength(1);
    expect(resultat.etatPublic.sac).toEqual([]);
    expect(resultat.etatPublic.objetsConnus).toEqual(expect.arrayContaining([
      { id: "livre", nom: "Livre", aliases: [], ramassable: false },
    ]));
    expect(verifierRecus(secret, [...fouilleNord().recus, ...resultat.recus]).evenements.at(-1)).toMatchObject({
      type: "examiner",
      cible: "livre",
      contexte: nord,
    });
  });

  test("ramasser puis donner dérive le sac côté serveur et autorise seulement le face-à-face", () => {
    const ramassage = executerInteraction({
      scenario,
      secret,
      verification: fouilleNord(),
      contexte: nord,
      intention: { action: "ramasser", cible: "cle" },
    });
    const verification = verifierRecus(secret, [...fouilleNord().recus, ...ramassage.recus]);
    const remise = executerInteraction({
      scenario,
      secret,
      verification,
      contexte: laurent,
      intention: { action: "donner", cible: "cle" },
    });

    expect(ramassage.etatPublic.sac).toEqual(["cle"]);
    expect(remise.ok).toBe(true);
    expect(remise.narration).toContain("Clé");
    expect(remise.etatPublic.sac).toEqual(["cle"]);
    expect(verifierRecus(secret, [...fouilleNord().recus, ...ramassage.recus, ...remise.recus]).evenements).toHaveLength(3);
  });

  test("fouiller signe une action sans examiner ni révéler les trouvailles", () => {
    const resultat = executerInteraction({
      scenario,
      secret,
      verification: vide(),
      contexte: nord,
      intention: { action: "fouiller", cible: "N" },
    });

    expect(resultat.ok).toBe(true);
    expect(resultat.recus).toHaveLength(1);
    expect(resultat.narration).toContain("• Livre");
    expect(resultat.narration).toContain("• Clé");
    expect(resultat.narration).not.toContain("Un livre ouvert.");
    expect(resultat.narration).not.toContain("Une clé gravée.");
    expect(verifierRecus(secret, resultat.recus).evenements[0]).toMatchObject({
      type: "fouiller",
      cible: "N",
      contexte: nord,
    });
    expect(deriverEtat(scenario, verifierRecus(secret, resultat.recus).evenements).flags).toEqual([]);
  });

  test("fouiller liste les objets même si leur examen reste verrouillé", () => {
    const verrouille = {
      ...scenario,
      conditionsActions: {
        "examiner:cle": { requiertTous: ["condition_absente"] },
      },
    };
    const resultat = executerInteraction({
      scenario: verrouille,
      secret,
      verification: vide(),
      contexte: nord,
      intention: { action: "fouiller", cible: "N" },
    });

    expect(resultat.ok).toBe(true);
    expect(resultat.recus).toHaveLength(1);
    expect(resultat.narration).toContain("• Livre");
    expect(resultat.narration).toContain("• Clé");
    expect(resultat.narration).not.toContain("Une clé gravée.");
  });

  test("refuse proprement une nouvelle action quand le journal a atteint sa borne", () => {
    const resultat = executerInteraction({
      scenario,
      secret,
      verification: verifierRecus(secret, chainePleine()),
      contexte: nord,
      intention: { action: "examiner", cible: "livre" },
    });

    expect(resultat).toEqual({ ok: false, code: "PROGRESSION_INSUFFISANTE" });
  });
});

test.each([undefined, "", "   "])("sans aperçu utile (%j), le secret reste absent de la narration et des faits de scène", async apercu => {
  const { projectionScene } = await import("../server/projection-scene.js");
  const jeu = structuredClone(scenario);
  jeu.objets.lettre.apercu = apercu;
  jeu.preconditions["examiner:lettre"] = ["livre_lu"];
  const sud = { type: "zone", id: "S" };
  let verification = vide();
  function jouer(contexte, action, cible) {
    const resultat = executerInteraction({ scenario: jeu, secret, verification, contexte, intention: { action, cible } });
    verification = verifierRecus(secret, [...verification.recus, ...resultat.recus]);
    return resultat.narration;
  }
  jouer(sud, "fouiller", "S");
  const masque = jouer(sud, "examiner", "lettre");
  expect(masque.trim()).not.toBe("");
  expect(masque).not.toContain(jeu.objets.lettre.description);
  expect(projectionScene(jeu, verification.evenements, sud).faits).toContainEqual({ cibleId: "lettre", texte: masque });
  jouer(nord, "fouiller", "N");
  jouer(nord, "examiner", "livre");
  expect(jouer(sud, "examiner", "lettre")).toBe(jeu.objets.lettre.description);
});
