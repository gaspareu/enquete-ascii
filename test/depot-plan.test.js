import { expect, test, onTestFinished } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { creerApplication } from "../server/app.js";
import { creerDepotEnquetes } from "../server/enquetes-store.js";

async function preparer() {
  const racine = await mkdtemp(join(tmpdir(), "plan-"));
  onTestFinished(() => rm(racine, { recursive: true, force: true }));
  const depot = creerDepotEnquetes({ racine, imagesDir: join(racine, "images") });
  const creation = await depot.creer({ id: "musee", modele: "initiation" });
  const fichier = join(racine, "musee", "scenario.json");
  const jeu = creerApplication({ depotEnquetes: depot });
  return { depot, fichier, jeu, ...creation };
}

test("lit Hélène et une enquête d’auteur sans changer la révision, le fichier ou le lancement", async () => {
  const { depot, fichier, jeu, revision } = await preparer();
  expect((await depot.lirePlan("helene")).enquete.personnages.laurent.nom).toBe("Laurent");
  const active = await depot.activer("musee", revision);
  const original = await readFile(fichier);
  const resultat = await depot.lirePlan("musee");
  expect(resultat.revision).toBe(active.revision);
  expect(resultat.enquete.personnages.camille.nom).toBe("Camille");
  await request(jeu).get("/jouer/musee").expect(200);
  const fouille = await request(jeu).post("/api/enquetes/musee/interagir").send({
    contexte: { type: "zone", id: "N" }, intention: { action: "fouiller", cible: "N" }, recus: [],
  }).expect(200);
  expect(fouille.body.recus).toHaveLength(1);
  expect(await readFile(fichier)).toEqual(original);
});

test.each(["prete", "brouillon"])("ouvre le fichier 2 (%s) dans l’atelier et réserve le lancement des brouillons à l’atelier", async statut => {
  const { depot, fichier, jeu, enquete } = await preparer();
  const convertie = (await depot.lirePlan("musee")).enquete;
  const source = { ...convertie, statut, plan: { ...convertie.plan, colonnes: 4, lignes: 6 } };
  const original = JSON.stringify(source);
  await writeFile(fichier, original);
  const lecture = await depot.lirePlan("musee");
  expect(lecture.enquete).toEqual(source);
  expect((await depot.lister({ inclureBrouillons: true })).map(e => e.id)).toContain("musee");
  expect((await depot.lister()).some(e => e.id === "musee")).toBe(statut === "prete");
  expect(await depot.lire("musee", { inclureBrouillons: true })).toEqual(lecture);
  if (statut === "brouillon") await expect(depot.lire("musee")).rejects.toMatchObject({ status: 404 });
  await expect(depot.enregistrer("musee", enquete, lecture.revision)).rejects.toMatchObject({ status: 400 });

  expect((await depot.creer({ id: "copie", sourceId: "musee" })).enquete).toEqual({ ...source, id: "copie", statut: "brouillon" });
  await request(jeu).get("/jouer/musee").expect(statut === "prete" ? 200 : 404);
  await request(jeu).get("/api/enquetes/musee/scenario").expect(statut === "prete" ? 200 : 404);
  const atelier = creerApplication({ mode: "editeur", depotEnquetes: depot, motDePasseAtelier: "phrase-locale-de-test" });
  await request(atelier).get("/jouer/musee").expect(401);
  const api = request.agent(atelier).auth("auteur", "phrase-locale-de-test");
  await api.get("/jouer/musee").expect(200);
  const vue = await api.get("/api/enquetes/musee/scenario").expect(200);
  expect(vue.body.plan).toEqual(source.plan);
  expect(vue.body.personnage.id).toBe("camille");
  expect(vue.body.revision).toBe(lecture.revision);
  expect(vue.body).not.toHaveProperty("personnages");
  expect(await readFile(fichier, "utf8")).toBe(original);
});

test("refuse les formats inconnus ou hybrides dès la lecture et la sauvegarde", async () => {
  const { depot, fichier, enquete, revision } = await preparer();
  for (const ajout of [{ plan: {} }, { personnages: {} }, { schemaVersion: 2 }, { schemaVersion: 42 }]) {
    await expect(depot.enregistrer("musee", { ...enquete, ...ajout }, revision)).rejects.toMatchObject({ status: 400 });
  }
  for (const ajout of [{ plan: {} }, { personnages: {} }, { schemaVersion: 2 }, { schemaVersion: 42 }]) {
    await writeFile(fichier, JSON.stringify({ ...enquete, ...ajout }));
    await expect(depot.lirePlan("musee")).rejects.toMatchObject({ status: 400 });
    await expect(depot.lire("musee", { inclureBrouillons: true })).rejects.toMatchObject({ status: 400 });
  }
});

test("crée un plan vide, contrôle les révisions, les images et l’activation depuis l’atelier", async () => {
  const { depot, revision, jeu } = await preparer();
  const app = creerApplication({ mode: "editeur", depotEnquetes: depot, motDePasseAtelier: "phrase-locale-de-test", jetonEditeur: "local" });
  const api = request.agent(app).auth("auteur", "phrase-locale-de-test").set("X-Editor-Token", "local");
  const base = "/api/editeur/enquetes";
  const vide = await api.post(base).send({ id: "vide", modele: "plan" }).expect(201);
  expect(vide.body.enquete).toMatchObject({ schemaVersion: 2, zones: {}, personnages: {}, plan: { placements: [] } });
  await api.get("/jouer/vide").expect(404);
  await api.post(base + "/vide/activation").set("X-Editor-Revision", vide.body.revision).send({}).expect(422);
  const url = base + "/musee";
  const source = (await depot.lirePlan("musee")).enquete;
  source.plan.colonnes = 4;
  source.plan.lignes = 6;
  source.personnages.camille.portraits.neutre = "/images/enquetes/musee/portrait.png";
  const sauve = await api.put(url).set("X-Editor-Revision", revision).send(source).expect(200);
  expect((await api.get(url).expect(200)).body.enquete).toEqual(source);
  await api.put(url).set("X-Editor-Revision", revision).send(source).expect(409);
  expect((await api.post(url + "/validation").send({})).body.erreurs[0].path).toBe("images");
  await api.get("/jouer/musee").expect(404);
  await api.post(url + "/images?nom=portrait.png").type("png").send(Buffer.from([137,80,78,71,13,10,26,10])).expect(200);
  expect((await api.post(url + "/validation").send({})).body.erreurs).toEqual([]);
  await request(jeu).get("/api/enquetes/musee/scenario").expect(404);
  await api.post(url + "/activation").set("X-Editor-Revision", sauve.body.revision).send({}).expect(200);
  await request(jeu).get("/api/enquetes/musee/scenario").expect(200);
  const copie = await depot.creer({ id: "bis", sourceId: "musee" });
  expect(copie.enquete.personnages.camille.portraits.neutre).toBe("/images/enquetes/bis/portrait.png");
});
