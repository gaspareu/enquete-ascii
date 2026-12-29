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

test.each(["prete", "brouillon"])("isole un fichier 2 (%s) de tous les consommateurs historiques", async statut => {
  const { depot, fichier, jeu, enquete } = await preparer();
  const convertie = (await depot.lirePlan("musee")).enquete;
  const source = { ...convertie, statut, plan: { ...convertie.plan, colonnes: 4, lignes: 6 } };
  const original = JSON.stringify(source);
  await writeFile(fichier, original);
  const lecture = await depot.lirePlan("musee");
  expect(lecture.enquete).toEqual(source);
  for (const inclureBrouillons of [true, false]) {
    expect((await depot.lister({ inclureBrouillons })).map(e => e.id)).not.toContain("musee");
  }
  await expect(depot.lire("musee", { inclureBrouillons: true })).rejects.toMatchObject({ status: 400 });
  if (statut === "brouillon") await expect(depot.lire("musee")).rejects.toMatchObject({ status: 404 });
  await expect(depot.enregistrer("musee", enquete, lecture.revision)).rejects.toMatchObject({ status: 400 });
  await expect(depot.activer("musee", lecture.revision)).rejects.toMatchObject({ status: 400 });
  await expect(depot.creer({ id: "copie", sourceId: "musee" })).rejects.toMatchObject({ status: 400 });
  await request(jeu).get("/jouer/musee").expect(404);
  await request(jeu).get("/api/enquetes/musee/scenario").expect(statut === "prete" ? 200 : 404);
  const atelier = creerApplication({ mode: "editeur", depotEnquetes: depot, motDePasseAtelier: "phrase-locale-de-test" });
  await request(atelier).get("/jouer/musee").auth("auteur", "phrase-locale-de-test").expect(404);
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
