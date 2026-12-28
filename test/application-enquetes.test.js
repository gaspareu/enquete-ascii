import { afterEach, describe, expect, test } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { creerApplication } from "../server/app.js";
import { creerDepotEnquetes } from "../server/enquetes-store.js";
import helene from "../data/enquetes/helene/scenario.json" with { type: "json" };

const temporaires = [];

async function preparer() {
  const base = await mkdtemp(join(tmpdir(), "enquetes-app-"));
  temporaires.push(base);
  const depotEnquetes = creerDepotEnquetes({
    racine: join(base, "data"),
    imagesDir: join(base, "images"),
  });
  return { depotEnquetes, app: creerApplication({ depotEnquetes, imagesDir: join(base, "images"), secret: "secret-test" }) };
}

afterEach(async () => {
  await Promise.all(temporaires.splice(0).map((base) => rm(base, { recursive: true, force: true })));
});

describe("application multi-enquêtes", () => {
  test("prévisualise un brouillon complet en mode éditeur et refuse une image absente", async () => {
    const { depotEnquetes } = await preparer();
    await depotEnquetes.creer({ id: "apercu", sourceId: "helene" });
    const app = creerApplication({ mode: "editeur", motDePasseAtelier: "phrase-locale-de-test", depotEnquetes, secret: "secret-test", jetonEditeur: "jeton-test" });
    expect((await request(app).get("/jouer/apercu").auth("auteur", "phrase-locale-de-test")).status).toBe(200);
    const { enquete, revision } = await depotEnquetes.lire("apercu", { inclureBrouillons: true });
    enquete.zones.N.illustration = "/images/enquetes/apercu/absente.png";
    await depotEnquetes.enregistrer("apercu", enquete, revision);
    expect((await request(app).get("/jouer/apercu").auth("auteur", "phrase-locale-de-test")).status).toBe(404);
    const diagnostic = await request(app).post("/api/editeur/enquetes/apercu/validation")
      .auth("auteur", "phrase-locale-de-test").set("X-Editor-Token", "jeton-test");
    expect(diagnostic.body.erreurs).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: "images" }),
    ]));
  });

  test("n'expose ni les brouillons ni les secrets du scénario et sert une enquête prête", async () => {
    const { app, depotEnquetes } = await preparer();
    const copie = await depotEnquetes.creer({ id: "copie", sourceId: "helene" });
    const listeAvant = await request(app).get("/api/enquetes");
    expect(listeAvant.status).toBe(200);
    expect(listeAvant.body.enquetes.map(({ id }) => id)).toContain("helene");
    expect(listeAvant.body.enquetes.map(({ id }) => id)).not.toContain("copie");
    expect((await request(app).get("/jouer/copie")).status).toBe(404);
    expect((await request(app).get("/api/enquetes/copie/scenario")).status).toBe(404);
    expect((await request(app).get("/api/editeur/session")).status).toBe(404);
    expect((await request(app).post("/api/editeur/enquetes/copie/generation-objets").send({})).status).toBe(404);

    await depotEnquetes.activer("copie", copie.revision);
    const listeApres = await request(app).get("/api/enquetes");
    expect(listeApres.body.enquetes.map(({ id }) => id)).toContain("copie");
    expect((await request(app).get("/jouer/copie")).status).toBe(200);
    const vue = await request(app).get("/api/enquetes/copie/scenario");
    expect(vue.status).toBe(200);
    expect(vue.body.personnage.nom).toBe("Laurent");
    expect(vue.body.objets).toBeUndefined();
    expect(vue.body.solution).toBeUndefined();
    expect(vue.body.declencheurs).toBeUndefined();
  });

  test("sert les observations immersives depuis le scénario JSON actif", async () => {
    const { app } = await preparer();
    const contexte = { type: "zone", id: "N" };
    const fouille = await request(app).post("/api/enquetes/helene/interagir").send({
      contexte, intention: { action: "fouiller", cible: "N" }, recus: [],
    });
    const examen = await request(app).post("/api/enquetes/helene/interagir").send({
      contexte, intention: { action: "examiner", cible: "distinction" }, recus: fouille.body.recus,
    });
    expect(examen.status).toBe(200);
    expect(examen.body.narration).toContain(helene.objets.distinction.observations.cadre);
  });

  test("lie les reçus à l'enquête et à sa révision enregistrée", async () => {
    const { app, depotEnquetes } = await preparer();
    const premiere = await depotEnquetes.creer({ id: "premiere", sourceId: "helene" });
    const seconde = await depotEnquetes.creer({ id: "seconde", sourceId: "helene" });
    await depotEnquetes.activer("premiere", premiere.revision);
    await depotEnquetes.activer("seconde", seconde.revision);
    const corps = { contexte: { type: "zone", id: "N" }, intention: { action: "fouiller", cible: "N" }, recus: [] };
    const depart = await request(app).post("/api/enquetes/premiere/interagir").send(corps);
    expect(depart.status).toBe(200);
    expect(depart.body.recus.length).toBeGreaterThan(0);
    const suite = { ...corps, recus: depart.body.recus };
    expect((await request(app).post("/api/enquetes/seconde/interagir").send(suite)).status).toBe(400);

    const { enquete, revision } = await depotEnquetes.lire("premiere", { inclureBrouillons: true });
    const sauve = await depotEnquetes.enregistrer("premiere", { ...enquete, titre: "Nouvelle révision" }, revision);
    await depotEnquetes.activer("premiere", sauve.revision);
    expect((await request(app).post("/api/enquetes/premiere/interagir").send(suite)).status).toBe(400);
  });
});

test("l’atelier exige un accès auteur, y compris pour le jeu en aperçu", async () => {
  const { depotEnquetes } = await preparer();
  const options = { mode: "editeur", depotEnquetes };
  expect(() => creerApplication(options)).toThrow(/MOT_DE_PASSE_ATELIER/);
  const mdp = "phrase-locale-de-test";
  const app = creerApplication({ ...options, motDePasseAtelier: mdp, portJeu: 3500 });
  await depotEnquetes.creer({ id: "prive", sourceId: "helene" });
  for (const chemin of ["/editeur/", "/api/editeur/session", "/jouer/prive", "/api/enquetes/prive/scenario"]) {
    await request(app).get(chemin).expect(401);
    await request(app).get(chemin).auth("auteur", mdp).expect(200);
  }
  await request(app).get("/api/editeur/session").auth("auteur", "incorrect").expect(401);
  const session = await request(app).get("/api/editeur/session").auth("auteur", mdp);
  expect(session.body.origineJeu).toBe("http://127.0.0.1:3500");
  expect(session.headers["cache-control"]).toContain("no-store");
});

test("repasser en brouillon retire la partie, son API et ses images du serveur joueur", async () => {
  const { app, depotEnquetes } = await preparer();
  const creation = await depotEnquetes.creer({ id: "publie", sourceId: "helene" });
  const image = creation.enquete.zones.N.illustration;
  await request(app).get(image).expect(404);
  const pret = await depotEnquetes.activer("publie", creation.revision);
  await request(app).get(image).expect(200);
  await request(app).get("/jouer/publie").expect(200);
  await depotEnquetes.enregistrer("publie", pret.enquete, pret.revision);
  for (const chemin of [image, "/jouer/publie", "/api/enquetes/publie/scenario"]) {
    await request(app).get(chemin).expect(404);
  }
});

test("les reçus historiques sont liés à la révision exposée", async () => {
  const { verifierRecus } = await import("../server/progression.js");
  const { app } = await preparer();
  const { body: { revision } } = await request(app).get("/api/scenario");
  const { body: { recus } } = await request(app).post("/api/interagir").send({
    contexte:{type:"zone",id:"N"}, intention:{action:"fouiller",cible:"N"}, recus:[]
  }).expect(200);
  expect(verifierRecus("secret-test", recus, { scenarioId: "historique:helene", revision }).ok).toBe(true);
  expect(verifierRecus("secret-test", recus, { scenarioId: "historique:helene", revision: "autre" }).ok).toBe(false);
  expect(verifierRecus("secret-test", recus).ok).toBe(false);
});
