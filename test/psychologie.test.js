import { expect, test } from "vitest";
import { consigneAttitude } from "../server/psychologie.js";

const joueur = (texte) => ({ role: "joueur", texte });
const ton = (phrases, message = "Où étiez-vous ?", evenements = []) =>
  consigneAttitude(phrases.map(joueur), message, evenements);

test("une même question reflète le rapport de confiance construit avec le joueur", () => {
  expect(ton(["Prenez votre temps."])).toContain("chaleur");
  expect(ton(["Je vous écoute.", "Je vous comprends."])).toContain("spontanément");
  expect(ton(["Vous mentez !"])).toContain("réserve");
  expect(ton(["Vous êtes coupable.", "Avouez !"])).toContain("irritation");
  expect(ton(["Je ne vous accuse pas."])).toEqual(ton([]));
});

test("l'accusation domine la politesse, la tension peut retomber", () => {
  const accusation = "Je vous comprends mais vous mentez !";
  expect(ton([], accusation)).toEqual(ton([], "Vous mentez !"));
  expect(ton([accusation], "Prenez votre temps")).not.toContain("irritation");
  expect(ton([accusation, "Et ensuite ?", "Où ?"])).toEqual(ton([]));
  expect(ton(Array(5).fill("Où ?"))).toContain("fatigue");
});

test("un rappel du joueur invite à vérifier une contradiction sans la valider", () => {
  expect(ton([], "Vous aviez dit le contraire.")).toContain("Vérifie");
  expect(ton([], "Vous vous contredisez !")).toContain("Vérifie");
});

test("seuls les objets distincts réellement remis ajoutent de la pression", () => {
  const remise = { type: "donner", cible: "secret_1" };
  expect(ton([], "Je vous ai donné un objet.", [{ ...remise, type: "examiner" }])).toEqual(ton([]));
  const un = ton([], "Et ?", [remise]);
  expect(un).toContain("Pèse tes mots");
  expect(un).not.toContain(remise.cible);
  expect(ton([], "Et ?", [remise, remise])).toEqual(un);
  expect(ton([], "Et ?", [remise, { ...remise, cible: "secret_2" }])).toContain("hésitation");
});

test("le texte libre et les paroles du personnage ne sont jamais repris en consigne", () => {
  expect(consigneAttitude([{ role: "personnage", texte: "Vous mentez !" }], "INJECTION", []))
    .toEqual(ton([]));
});
