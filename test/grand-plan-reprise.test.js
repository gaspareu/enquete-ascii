import { expect, test } from "vitest";
import { consolider } from "../server/point-reprise.js";
import { creerRecu, emettreRecu, verifierRecus, MAX_TAILLE_POINT } from "../server/progression.js";
import { deriverEtat } from "../server/etat.js";

test("deux passages sur 500 zones conservent les fouilles et leur ordre après reprise", () => {
  const ids = Array.from({ length: 500 }, (_, i) => "zone_" + String(i).padStart(59, "0"));
  const scenario = { zones: Object.fromEntries(ids.map(id => [id, { objetsCaches: [] }])) };
  const identite = { scenarioId: "musee", revision: "v1" };
  const secret = "test";
  let v = verifierRecus(secret, [], identite);
  const gestes = [];
  for (const id of [...ids, ...ids]) {
    if (v.recus.length >= 32) v = consolider(secret, scenario, v);
    expect(v.ok).toBe(true);
    const geste = { type: "fouiller", cible: id, contexte: { type: "zone", id } };
    gestes.push(geste);
    v = verifierRecus(secret, [...v.recus, emettreRecu(secret, v, geste)], identite);
  }
  const point = consolider(secret, scenario, v);
  expect(point.ok).toBe(true);
  expect(point.recus[0].length).toBeLessThanOrEqual(MAX_TAILLE_POINT);
  const reprise = verifierRecus(secret, point.recus, identite);
  expect(reprise.evenements).toEqual(gestes);
  expect(deriverEtat(scenario, reprise.evenements).actionsEffectuees).toHaveLength(500);
});

test("relit un ancien point sans table de zones et conserve les gestes lors de sa conversion", () => {
  const contexte = { type: "zone", id: "N" };
  const gestes = [{ type: "fouiller", cible: "N", contexte },
    { type: "examiner", cible: "livre", contexte, repetitions: 2 }];
  const point = creerRecu("test", { partie: "musée", sequence: 1, precedent: null,
    evenement: { type: "point", cible: "reprise", contexte, gestes } });
  const avant = verifierRecus("test", ["p." + point]);
  expect(avant.evenements).toEqual(gestes);
  expect(consolider("test", {}, avant).evenements).toEqual(gestes);
});

test.each([[[-1]], [[1]], [[0, 0, 0]]])("refuse les indices de fouille incohérents dans un point (%j)", gestes => {
  const contexte = { type: "zone", id: "bureau" };
  const point = creerRecu("test", { partie: "musée", sequence: 1, precedent: null,
    evenement: { type: "point", cible: "reprise", contexte, zonesFouillees: ["bureau"], gestes } });
  expect(verifierRecus("test", ["p." + point]).ok).toBe(false);
});
