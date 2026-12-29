import { planPublic } from "./plan-enquete.js";
import { createHash } from "node:crypto";
import { nombreExamens } from "./point-reprise.js";
// Routes HTTP : le scénario complet, les reçus et l'autorisation restent côté
// serveur. Le navigateur ne reçoit qu'une vue d'ambiance et des résultats publics.

import express from "express";
import { creerRouteurTour } from "./tour.js";
import { resoudreTourScene } from "./agents/scene.js";
import { MODELE_EXPLORATION_PAR_DEFAUT } from "./model.js";
import { construitProjectionPrompt } from "./prompt.js";
import {
  valideRequeteChat,
  valideRequeteInterprete,
  valideRequeteInteraction,
  valideDebrief,
  valideRequeteVoix,
} from "./validate.js";
import { construireCatalogueInterprete, resoudreIntention } from "./interprete.js";
import { verifierRecus, emettreRecu, MAX_RECUS } from "./progression.js";
import { deriverEtat, deriverFlagsVisibles } from "./etat.js";
import { evaluerCapacite } from "./capacites.js";
import { executerInteraction } from "./interactions.js";
import { agregeScore } from "./scoring.js";
import { noterDebrief } from "./juge.js";
import { repondreEnFlux } from "./claude.js";
import { synthetiserVoix } from "./voix.js";
import { pistesPourFlags } from "./pistes.js";
import { composerObservation } from "./observations.js";

function vueZonePublique(zone) {
  const { nom, article, aliases, description, illustration } = zone;
  return { nom, article, aliases, description, illustration };
}

// Projection explicite : ne jamais passer directement une partie du scénario, car
// un futur champ de règles ou de visibilité deviendrait sinon public par accident.
export function vuePublique(scenario) {
  const zones = {};
  for (const [id, zone] of Object.entries(scenario.zones)) zones[id] = vueZonePublique(zone);
  return {
    orchestration: "scenes",
    ...(scenario.plan && { plan: planPublic(scenario.plan) }),
    titre: scenario.titre,
    intro: scenario.intro,
    personnage: {
      id: scenario.personnage.id ?? "laurent",
      nom: scenario.personnage.nom,
      visage: scenario.personnage.visage,
      portraits: Object.fromEntries(
        ["neutre", "mefiant", "irrite", "inquiet"].map((humeur) => [
          humeur, scenario.personnage.portraits?.[humeur] ?? "",
        ]),
      ),
    },
    zones,
    debrief: {
      questions: scenario.debrief.questions.map(({ id, question }) => ({ id, question })),
    },
  };
}

function messageRefus(capacite) {
  if (capacite.code === "CIBLE_HORS_PORTEE") {
    return "Cet objet n'est pas dans la zone que vous observez.";
  }
  if (capacite.code === "CONTEXTE_INTERDIT") {
    return "Cette action n'est pas possible depuis ici.";
  }
  return "Cette action n'est pas possible pour le moment.";
}

function signerEvenementsDialogue(secret, verification, evenements, personnageId, identite) {
  let courant = verification;
  const chaine = [...verification.recus];
  const nouveaux = [];
  for (const evenement of evenements) {
    const recu = emettreRecu(secret, courant, {
      type: "dialogue",
      cible: evenement,
      contexte: { type: "personnage", id: personnageId },
    });
    chaine.push(recu);
    courant = verifierRecus(secret, chaine, identite);
    if (!courant.ok) throw new Error("Chaîne de progression invalide.");
    nouveaux.push(recu);
  }
  return nouveaux;
}

export function creerRouteur({
  scenario,
  secret,
  scenarioId,
  revision,
  client,
  model,
  voix = null,
  repondreFluxFn = repondreEnFlux,
  noterFn = noterDebrief,
  synthetiserFn = synthetiserVoix,
  resoudreIntentionFn = resoudreIntention,
  modelInterprete = model,
  composerObservationFn = composerObservation,
  agentSceneFn = resoudreTourScene,
  modelExploration = MODELE_EXPLORATION_PAR_DEFAUT,
}) {
  if ((scenarioId === undefined) !== (revision === undefined)) {
    throw new TypeError("L'identifiant et la révision de l'enquête sont requis ensemble.");
  }
  const routeur = express.Router();
  const personnageId = scenario.personnage?.id ?? "laurent";
  const identite = { scenarioId, revision, personnageId };
  const idsDebrief = new Set(scenario.debrief.questions.map((q) => q.id));

  routeur.use(creerRouteurTour({ scenario, secret, scenarioId, revision, client, model, modelExploration, agentSceneFn, repondreFluxFn }));

  const revisionPublique = revision ?? createHash("sha256").update(JSON.stringify(scenario)).digest("base64url");
  routeur.get("/scenario", (_req, res) => res.json({ ...vuePublique(scenario), revision: revisionPublique }));

  routeur.post("/interpreter", async (req, res) => {
    const demande = valideRequeteInterprete(req.body, scenario);
    if (!demande.ok) return res.status(400).json({ erreur: demande.erreur });
    const verification = verifierRecus(secret, demande.valeur.recus, identite);
    if (!verification.ok) return res.status(400).json({ erreur: "Reçus invalides." });
    if (!client) {
      return res.status(503).json({
        erreur: "Interprète indisponible. Renseignez ANTHROPIC_API_KEY dans .env.",
      });
    }
    try {
      const catalogue = construireCatalogueInterprete(scenario, verification.evenements, demande.valeur.contexte);
      const decision = await resoudreIntentionFn(client, {
        message: demande.valeur.message,
        historique: demande.valeur.historique,
        catalogue,
        model: modelInterprete,
      });
      return res.json({ decision });
    } catch (err) {
      console.error("Erreur interprète:", err?.message ?? err);
      return res.status(502).json({ erreur: "L'interprète est indisponible pour le moment." });
    }
  });

  routeur.post("/interagir", (req, res) => {
    const demande = valideRequeteInteraction(req.body, scenario);
    if (!demande.ok) return res.status(400).json({ erreur: demande.erreur });
    const verification = verifierRecus(secret, demande.valeur.recus, identite);
    if (!verification.ok) return res.status(400).json({ erreur: "Reçus invalides." });

    const resultat = executerInteraction({
      scenario,
      secret,
      verification,
      contexte: demande.valeur.contexte,
      intention: demande.valeur.intention,
    });
    if (!resultat.ok) return res.status(403).json({ erreur: messageRefus(resultat) });
    const verificationApres = verifierRecus(secret, [...verification.recus, ...resultat.recus], identite);
    if (!verificationApres.ok) {
      console.error("Erreur de signature après interaction.");
      return res.status(500).json({ erreur: "Cette action est impossible pour le moment." });
    }
    let narration = resultat.narration;
    if (demande.valeur.intention.action === "examiner") {
      const cible = demande.valeur.intention.cible;
      const objet = scenario.objets[cible];
      const examenNumero = nombreExamens(verification.evenements, cible) + 1;
      narration = composerObservationFn({
        texteVisible: resultat.narration,
        observations: objet.observations ?? {},
        limites: objet.limites ?? {},
        angle: demande.valeur.angle ?? "aspect",
        examenNumero,
      });
    }
    return res.json({
      narration,
      recus: resultat.recus,
      etatPublic: resultat.etatPublic,
      pistes: pistesPourFlags(scenario, deriverFlagsVisibles(scenario, verificationApres.evenements)),
    });
  });

  routeur.post("/chat", async (req, res) => {
    const demande = valideRequeteChat(req.body, scenario);
    if (!demande.ok) return res.status(400).json({ erreur: demande.erreur });
    const verification = verifierRecus(secret, demande.valeur.recus, identite);
    if (!verification.ok) return res.status(400).json({ erreur: "Reçus invalides." });

    const etat = deriverEtat(scenario, verification.evenements);
    const capacite = evaluerCapacite(scenario, etat, {
      contexte: demande.valeur.contexte,
      intention: { action: "dialoguer", cible: personnageId },
    });
    if (!capacite.ok) return res.status(403).json({ erreur: messageRefus(capacite) });
    if (!client) {
      return res.status(503).json({
        erreur: "Clé API Anthropic non configurée. Renseignez ANTHROPIC_API_KEY dans .env.",
      });
    }

    let projection;
    try {
      projection = construitProjectionPrompt(scenario, deriverFlagsVisibles(scenario, verification.evenements));
    } catch (err) {
      console.error("Erreur préparation prompt:", err?.message ?? err);
      return res.status(502).json({ erreur: "Le personnage est injoignable pour le moment." });
    }
    const evenementsAutorises = projection.evenementsAutorises.filter(
      (evenement) => !etat.actionsEffectuees.includes(evenement),
    );

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.flushHeaders?.();
    const ecrire = (chunk) => {
      if (!res.writableEnded) res.write(chunk);
    };

    try {
      const sortie = await repondreFluxFn(client, {
        system: projection.system,
        historique: demande.valeur.historique,
        message: demande.valeur.message,
        model,
        evenementsAutorises,
        personnageNom: scenario.personnage.nom,
      }, (evenement) => {
        if (evenement?.type === "didascalie" && typeof evenement.texte === "string") {
          ecrire(`event: didascalie\ndata: ${JSON.stringify({ texte: evenement.texte })}\n\n`);
        } else if (evenement?.type === "delta" && typeof evenement.texte === "string") {
          ecrire(`event: delta\ndata: ${JSON.stringify({ texte: evenement.texte })}\n\n`);
        }
      });
      const exprimes = (sortie?.evenementsExprimes ?? []).filter((evenement) =>
        evenementsAutorises.includes(evenement),
      );
      const uniques = [...new Set(exprimes)];
      const recus = verification.recus.length + uniques.length <= MAX_RECUS
        ? signerEvenementsDialogue(secret, verification, uniques, personnageId, identite)
        : [];
      const verificationApres = verifierRecus(secret, [...verification.recus, ...recus], identite);
      const flagsApres = verificationApres.ok
        ? deriverFlagsVisibles(scenario, verificationApres.evenements)
        : deriverFlagsVisibles(scenario, verification.evenements);
      ecrire(`event: progression\ndata: ${JSON.stringify({
        recus,
        pistes: pistesPourFlags(scenario, flagsApres),
      })}\n\n`);
      ecrire("event: fin\ndata: {}\n\n");
    } catch (err) {
      console.error("Erreur appel Claude (flux):", err?.message ?? err);
      ecrire(`event: erreur\ndata: ${JSON.stringify({
        erreur: "Le personnage est injoignable pour le moment.",
      })}\n\n`);
    } finally {
      res.end();
    }
  });

  routeur.post("/debrief", async (req, res) => {
    const vd = valideDebrief(req.body, idsDebrief);
    if (!vd.ok) return res.status(400).json({ erreur: vd.erreur });
    if (!client) {
      return res.status(503).json({
        erreur: "Clé API Anthropic non configurée. Renseignez ANTHROPIC_API_KEY dans .env.",
      });
    }
    try {
      const notes = await noterFn(client, { scenario, reponses: vd.valeur, model });
      return res.json(agregeScore(scenario, notes));
    } catch (err) {
      console.error("Erreur notation débrief:", err?.message ?? err);
      return res.status(502).json({ erreur: "L'examinateur est injoignable pour le moment." });
    }
  });

  routeur.post("/voix", async (req, res) => {
    const v = valideRequeteVoix(req.body);
    if (!v.ok) return res.status(400).json({ erreur: v.erreur });
    if (!voix) {
      return res.status(503).json({
        erreur: "Voix non configurée. Renseignez ELEVENLABS_API_KEY dans .env.",
      });
    }
    try {
      const audio = await synthetiserFn(fetch, {
        texte: v.valeur.texte,
        voiceId: voix.voiceId,
        model: voix.model,
        apiKey: voix.apiKey,
      });
      res.setHeader("Content-Type", "audio/mpeg");
      return res.send(audio);
    } catch (err) {
      console.error("Erreur synthèse vocale:", err?.message ?? err);
      return res.status(502).json({ erreur: "La voix est indisponible pour le moment." });
    }
  });

  return routeur;
}
