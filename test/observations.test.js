import { describe, test, expect } from "vitest";
import { composerObservation } from "../server/observations.js";

const observations = {
  feuilles: "Les feuilles se recourbent sur les bords.",
  terre: "La terre est sèche sous la surface.",
};
const limites = { date: "Rien ne permet de dire depuis quand elle est ainsi." };

describe("composerObservation", () => {
  test("répond avec un détail approuvé et l'incertitude déclarée pour l'objet", () => {
    const resultat = composerObservation({
      texteVisible: "Une plante aux feuilles flétries.", observations, limites,
      angle: "date", examenNumero: 1,
    });

    expect(resultat).toContain("Une plante aux feuilles flétries.");
    expect(resultat).toContain(observations.feuilles);
    expect(resultat).toContain(limites.date);
  });

  test("une question répétée choisit un autre détail sans changer le fait établi", () => {
    const resultat = composerObservation({
      texteVisible: "Une plante aux feuilles flétries.", observations, limites,
      angle: "date", examenNumero: 2,
    });

    expect(resultat).toContain(observations.terre);
    expect(resultat).not.toContain(observations.feuilles);
    expect(resultat).toContain(limites.date);
  });

  test("un angle falsifié ne peut faire apparaître qu'un détail autorisé", () => {
    const resultat = composerObservation({
      texteVisible: "Une plante aux feuilles flétries.", observations, limites,
      angle: "secret", examenNumero: 1,
    });

    expect(resultat).toBe("Une plante aux feuilles flétries.\nLes feuilles se recourbent sur les bords.");
  });
});

test("une conclusion non définie reste incertaine pour n'importe quel objet", () => {
  const resultat = composerObservation({ texteVisible: "Une marque sur un objet.", angle: "identite" });
  expect(resultat).toContain("Cette observation n’apporte pas de précision certaine sur ce point.");
  expect(resultat).not.toContain("Laurent");
});

describe("questions ciblées", () => {
  const base = { texteVisible: "Une plante.", observations, limites };
  test.each(["La TERRE ?", "Est-elle seche ?", "Les surfaces sont-elles humides ?"])(
    "sélectionne le détail demandé dès le premier examen : %s", (question) => {
      expect(composerObservation({ ...base, question })).toBe("Une plante.\n" + observations.terre);
    },
  );
  test("une datation sans détail correspondant omet les éléments décoratifs", () => {
    const texte = composerObservation({ ...base, angle: "date", question: "Depuis quand ?" });
    expect(texte).toBe("Une plante.\n" + limites.date);
  });
  test("une question de cause conserve la trace visée et reste prudente", () => {
    const texte = composerObservation({ ...base, angle: "cause", question: "Pourquoi cette terre sèche ?" });
    expect(texte).toContain(observations.terre);
    expect(texte).toContain("précision certaine");
  });
  test("une demande ouverte varie toujours les détails", () => {
    expect(composerObservation({ ...base, question: "Je regarde à nouveau.", examenNumero: 2 })).toContain(observations.terre);
  });
});
