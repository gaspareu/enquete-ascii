import { expect, test, vi, onTestFinished } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { creerApplication } from "../server/app.js";
import { creerDepotEnquetes } from "../server/enquetes-store.js";
import { validerEnquete } from "../server/enquetes-schema.js";
import { projectionScene } from "../server/projection-scene.js";
import { consolider } from "../server/point-reprise.js";
import { emettreRecu, verifierRecus } from "../server/progression.js";
import { decoupeTrames } from "../public/sse.js";

const api = "/api/enquetes/musee";
const bureau = { type: "zone", id: "bureau" };
const vide = { type: "zone", id: "coin-vide" };
const personnage = { type: "personnage", id: "camille" };

async function preparer() {
  const racine = await mkdtemp(join(tmpdir(), "moteur-"));
  onTestFinished(() => rm(racine, { recursive: true, force: true }));
  const imagesDir = join(racine, "images");
  const depot = creerDepotEnquetes({ racine, imagesDir });
  await depot.creer({ id: "musee", modele: "initiation" });
  const { enquete } = await depot.lirePlan("musee");
  const source = {
    ...enquete, statut: "prete",
    plan: { colonnes: 4, lignes: 6, prive: "secret-plan", placements: [
      { type: "personnage", reference: "camille", x: 0, y: 0 },
      { type: "zone", reference: "bureau", x: 3, y: 5 },
      { type: "zone", reference: "coin-vide", x: 1, y: 3 },
      { type: "zone", reference: "E", x: 0, y: 2 },
    ] },
    zones: { bureau: { ...enquete.zones.N, prive: "secret-zone" }, "coin-vide": enquete.zones.S, E: enquete.zones.E },
    conditionsActions: { "examiner:recu_atelier": { requiertTous: ["fouiller:bureau"] } },
    faitsHistoire: { recu: { texte: "Le reçu est déchiffré." } },
    hooksHistoire: [{ id: "lecture", apres: "examiner:recu_atelier", requiertTous: ["reparation_identifiee"],
      destinataire: { sceneId: "zone:coin-vide", role: "exploration" }, ajouterFaits: ["recu"] }],
  };
  const fichier = join(racine, "musee", "scenario.json");
  const publier = valeur => writeFile(fichier, JSON.stringify(valeur));
  await publier(source);
  const create = vi.fn();
  const jeu = request(creerApplication({ depotEnquetes: depot, imagesDir, client: { messages: { create } } }));
  return { depot, jeu, source, publier, create, fichier, imagesDir };
}

test("projette les seuls champs publics du plan et conserve la révision source", async () => {
  const { depot, jeu, source, fichier } = await preparer();
  const { revision } = await depot.lirePlan("musee");
  const { body, text } = await jeu.get(api + "/scenario").expect(200);
  expect(body).toMatchObject({ revision, personnage: { id: "camille" }, zones: { bureau: { nom: source.zones.bureau.nom } } });
  expect(body.plan).toEqual({ colonnes: 4, lignes: 6, placements: source.plan.placements });
  for (const secret of ["secret-plan", "secret-zone", "recu_atelier", "objetsCaches", "solution", "bareme",
    "personnages", "personnalite", "hooksHistoire", "faitsHistoire", "conditionsActions", "connaissances"]) {
    expect(text).not.toContain(secret);
  }
  expect((await jeu.get("/api/enquetes")).body.enquetes.map(e => e.id)).toContain("musee");
  expect(await readFile(fichier, "utf8")).toBe(JSON.stringify(source));
});

test("contrôle le plan et le récit avant la publication", async () => {
  const { jeu, source, publier } = await preparer();
  expect(validerEnquete(source).erreurs).toEqual([]);
  for (const modifier of [
    e => e.plan.placements[1].x = 4,
    e => e.plan.placements.pop(),
    e => e.titre = "",
    e => e.personnages.camille.visage = "",
    e => e.zones.bureau.aliases = [{}],
    e => e.zones.bureau.objetsCaches = ["absent"],
    e => e.objets.recu_atelier.description = "",
    e => e.conditionsActions["fouiller:bureau"] = { requiertTous: ["examiner:recu_atelier"] },
    e => e.hooksHistoire[0].apres = "fouiller:bureau:",
    e => e.hooksHistoire[0].destinataire.sceneId = "zone:absente",
  ]) {
    const invalide = structuredClone(source);
    modifier(invalide);
    expect(validerEnquete(invalide).erreurs.length, String(modifier)).toBeGreaterThan(0);
    await publier(invalide);
    await jeu.get("/jouer/musee").expect(404);
    await jeu.get(api + "/scenario").expect(404);
  }
});

test("vérifie les portraits et les illustrations et réserve les images non référencées", async () => {
  const { jeu, source, publier, imagesDir } = await preparer();
  const prefixe = "/images/enquetes/musee/";
  source.personnages.camille.portraits.neutre = prefixe + "portrait.png";
  source.zones.bureau.illustration = prefixe + "bureau.png";
  await publier(source);
  await mkdir(join(imagesDir, "musee"), { recursive: true });
  for (const nom of ["portrait.png", "bureau.png"]) {
    await jeu.get("/jouer/musee").expect(404);
    await jeu.get(api + "/scenario").expect(404);
    await writeFile(join(imagesDir, "musee", nom), "image");
  }
  await writeFile(join(imagesDir, "musee", "autre.png"), "image");
  await jeu.get(prefixe + "portrait.png").expect(200);
  await jeu.get(prefixe + "bureau.png").expect(200);
  await jeu.get(prefixe + "autre.png").expect(404);
});

test("sépare les observations de deux scènes de même référence", async () => {
  const { source, publier, depot } = await preparer();
  source.personnages = { bureau: source.personnages.camille };
  source.plan.placements[0].reference = "bureau";
  await publier(source);
  const { enquete: scenario } = await depot.lire("musee");
  const evenements = [{ type: "fouiller", cible: "bureau", contexte: bureau },
    { type: "examiner", cible: "recu_atelier", contexte: bureau }];
  const projection = projectionScene(scenario, evenements, { type: "personnage", id: "bureau" });
  expect(projection.catalogue.objetsConnus).toEqual([]);
  expect(projection.faits).toEqual([]);
  expect(projection.catalogue.plan).toEqual({ colonnes: 4, lignes: 6, placements: source.plan.placements });
});

test("navigue, fouille, examine et reprend par référence, avec mémoire et hook locaux", async () => {
  const { jeu, create, publier, source } = await preparer();
  const decision = input => create.mockResolvedValueOnce({ content: [{ type: "tool_use", name: "decider_tour_scene", input }] });
  const tour = async (contexte, demande, avant = { recus: [] }) => {
    const rep = await jeu.post(api + "/tour").send({ contexte, ...demande, ...avant }).expect(200);
    const trames = decoupeTrames(rep.text).trames.map(({ event, data }) => ({ event, ...JSON.parse(data) }));
    expect(trames.map(t => t.event)).not.toContain("erreur");
    return { trames, etat: { recus: [...avant.recus, ...trames.flatMap(t => t.recus ?? [])],
      memoireConversation: trames.find(t => t.event === "memoire").token } };
  };
  await jeu.post(api + "/tour").send({ contexte: personnage, navigation: { type: "zone", id: "absente" } }).expect(400);
  const nav = await tour(personnage, { navigation: bureau });
  expect(nav.trames).toContainEqual(expect.objectContaining({ sceneId: "zone:bureau" }));
  const examiner = { type: "interagir", action: "examiner", cibleId: "recu_atelier" };
  decision(examiner);
  const refuse = await tour(bureau, { message: "Examiner le reçu" });
  expect(refuse.etat.recus).toHaveLength(0);
  decision({ type: "interagir", action: "fouiller", cibleId: bureau.id });
  const fouille = await tour(bureau, { message: "Fouiller le bureau" });
  expect(fouille.etat.recus).toHaveLength(1);
  decision(examiner);
  const examen = await tour(bureau, { message: "Lire le reçu" }, fouille.etat);
  expect(examen.etat.recus).toHaveLength(2);
  expect(JSON.stringify(create.mock.lastCall[0].messages)).toContain("Fouiller le bureau");
  decision({ type: "interagir", action: "fouiller", cibleId: vide.id });
  const decor = await tour(vide, { message: "Fouiller ici" }, examen.etat);
  expect(decor.etat.recus).toHaveLength(3);
  expect(create.mock.lastCall[0].system).toContain(source.faitsHistoire.recu.texte);
  expect(create.mock.lastCall[0].messages).toHaveLength(1);
  expect(JSON.stringify(decor.trames)).not.toContain("Vous y découvrez");
  const reprise = await jeu.post(api + "/reprise").send({ contexte: vide, ...decor.etat }).expect(200);
  expect(reprise.body.etatPublic.objetsConnus.map(o => o.id)).toEqual(["recu_atelier"]);

  source.plan.placements[1].y = 4;
  source.zones.bureau.nom = "Comptoir";
  await publier(source);
  await jeu.post(api + "/reprise").send({ contexte: vide, ...decor.etat }).expect(400);
  await jeu.post(api + "/reprise").send({ contexte: bureau, ...nav.etat }).expect(400);
  const apres = await tour(personnage, { navigation: bureau });
  expect(apres.trames).toContainEqual(expect.objectContaining({ sceneId: "zone:bureau" }));
  expect(JSON.stringify(apres.trames)).toContain("Comptoir");
});

test("le point de reprise conserve la clé du personnage actif", async () => {
  const { depot } = await preparer();
  const { enquete, revision } = await depot.lire("musee");
  const identite = { scenarioId: enquete.id, revision, personnageId: enquete.personnage.id };
  const vide = verifierRecus("stable", [], identite);
  const recu = emettreRecu("stable", vide, { type: "dialogue", cible: "aveu", contexte: personnage });
  const avant = verifierRecus("stable", [recu], identite);
  const apres = consolider("stable", enquete, avant);
  expect(apres).toMatchObject({ ok: true, ...identite, evenements: avant.evenements });
});

test("le diagnostic complet d’un brouillon exige toutes les entités sur le plan", async () => {
  const { source } = await preparer();
  source.statut = "brouillon";
  source.plan.placements.pop();
  expect(validerEnquete(source, { complete: false }).erreurs).toEqual([]);
  expect(validerEnquete(source).erreurs).toContainEqual(expect.objectContaining({ path: "plan" }));
});
