import { test, expect, vi } from "vitest";
import request from "supertest";
import express from "express";
import { scenario } from "../data/scenario.js";
import { creerRouteur } from "../server/chat.js";
import { decoupeTrames } from "../public/sse.js";
import { emettreRecu, verifierRecus } from "../server/progression.js";
import { deriverEtat, deriverFlagsVisibles } from "../server/etat.js";

const contexte = { type: "zone", id: "N" };
const identite = { scenarioId: "test", revision: "v1" };
function monter(options = {}) {
  const agentSceneFn = vi.fn(async () => ({ type: "interagir", action: "fouiller", cibleId: "N" }));
  const app = express();
  app.use(express.json({limit:"256kb"}), creerRouteur({scenario, secret: "stable", ...identite, client:{}, agentSceneFn, ...options}));
  return { app, agentSceneFn };
}
function chaine(evenements) {
  let verification = verifierRecus("stable", [], identite);
  for (const evenement of evenements) {
    const recu = emettreRecu("stable", verification, { contexte, ...evenement });
    verification = verifierRecus("stable", [...verification.recus, recu], identite);
  }
  return verification;
}
const fouille = { type:"fouiller", cible:"N" };
const trames = rep => decoupeTrames(rep.text).trames.map(({event,data}) => ({event,...JSON.parse(data)}));

test("une partie pleine continue, avec une mémoire liée au nouveau point", async () => {
  const {app} = monter();
  const avant = chaine(Array(100).fill(fouille));
  const rep = await request(app).post("/tour").send({ contexte, message:"fouille", recus:avant.recus }).expect(200);
  const suite = trames(rep).filter(t => t.event === "progression");
  expect(suite[0]?.remplacerRecus).toBe(true);
  expect(trames(rep).some(t => t.event === "observation")).toBe(true);
  const recus = suite.flatMap(t => t.recus);
  const memoireConversation = suite.at(-1).memoireConversation;
  expect(recus.length).toBeLessThan(5);
  const corps = { contexte, recus, memoireConversation };
  const nouveau = monter();
  const reprise = await request(nouveau.app).post("/reprise").send(corps).expect(200);
  expect(reprise.body.etatPublic.objetsConnus.length).toBeGreaterThan(0);
  expect(reprise.body).not.toHaveProperty("flags");
  expect(nouveau.agentSceneFn).not.toHaveBeenCalled();
  for (const options of [{secret:"autre"}, {revision:"v2"}]) {
    await request(monter(options).app).post("/reprise").send(corps).expect(400);
  }
  for (const modif of [{recus:[]},{recus:[recus[0]+"x"]},{memoireConversation:null},{contexte:{type:"zone",id:"X"}}]) {
    await request(app).post("/reprise").send({...corps,...modif}).expect(400);
  }
});

test("la consolidation conserve les prérequis, leur chronologie et les examens", async () => {
  const { consolider, nombreExamens } = await import("../server/point-reprise.js");
  const examen = cible => ({ type:"examiner", cible });
  const a = examen("agenda"), b = examen("telephone");
  const avant = chaine([a,b,a,...Array(35).fill(a),fouille]);
  const apres = consolider("stable", scenario, avant);
  expect(apres.ok).toBe(true);
  expect(apres.recus).toHaveLength(1);
  expect(nombreExamens(apres.evenements,"agenda")).toBe(37);
  expect(deriverEtat(scenario, apres.evenements)).toEqual(deriverEtat(scenario, avant.evenements));
  expect(deriverFlagsVisibles(scenario, apres.evenements)).toEqual(deriverFlagsVisibles(scenario, avant.evenements));
  expect(apres.evenements.at(-1)).toMatchObject(fouille);
});

test("la clé persiste localement et refuse une configuration tronquée", async () => {
  const { cleProgression } = await import("../server/cle-progression.js");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const dossier = mkdtempSync("test-cle-");
  try {
    const fichier = dossier + "/cle";
    expect(cleProgression("", fichier)).toEqual(cleProgression("", fichier));
    expect(cleProgression("ab".repeat(32), fichier)).toEqual(Buffer.from("ab".repeat(32),"hex"));
    expect(() => cleProgression("court", fichier)).toThrow();
  } finally { rmSync(dossier, {recursive:true}); }
});

test("plusieurs consolidations permettent mille fouilles sans perdre le sac ni le dialogue", async () => {
  const { consolider } = await import("../server/point-reprise.js");
  let v = chaine([fouille, {type:"ramasser", cible:"grand_cru"}, {type:"dialogue", cible:"temoignage"}]);
  const etat = deriverEtat(scenario, v.evenements);
  expect(etat.sac).toContain("grand_cru");
  for (let i = 0; i < 1000; i++) {
    if (v.recus.length >= 32) v = consolider("stable", scenario, v);
    const recu = emettreRecu("stable", v, {...fouille, contexte});
    v = verifierRecus("stable", [...v.recus, recu], identite);
  }
  expect(v.ok).toBe(true);
  expect(deriverEtat(scenario, v.evenements)).toEqual(etat);
  expect(v.evenements.length).toBeLessThan(40);
  expect(verifierRecus("stable", [v.recus[0].slice(2)], identite).ok).toBe(false);
});
