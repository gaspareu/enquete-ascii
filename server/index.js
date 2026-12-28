import { MODELE_PAR_DEFAUT, MODELE_EXPLORATION_PAR_DEFAUT, verifierModelesScenes } from "./model.js";
import { cleProgression } from "./cle-progression.js";
import { creerApplication } from "./app.js";
import { creerClient } from "./claude.js";

try {
  process.loadEnvFile();
} catch {
  // Les variables d'environnement exportées restent utilisables sans .env.
}

let client = null;
if (process.env.ANTHROPIC_API_KEY) {
  try {
    client = creerClient();
  } catch (erreur) {
    console.warn("Client Claude non initialisé:", erreur?.message ?? erreur);
  }
} else {
  console.warn("ANTHROPIC_API_KEY absent : l'interprète et le dialogue seront indisponibles.");
}

const voix = process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID
  ? {
      apiKey: process.env.ELEVENLABS_API_KEY,
      voiceId: process.env.ELEVENLABS_VOICE_ID,
      model: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2",
    }
  : null;

const modelPersonnage = process.env.MODELE_SCENE_PERSONNAGE || process.env.MODEL || MODELE_PAR_DEFAUT;
const modelExploration = process.env.MODELE_SCENE_EXPLORATION || MODELE_EXPLORATION_PAR_DEFAUT;
if (client) await verifierModelesScenes(client, [modelPersonnage, modelExploration]);

const options = {
  secret: cleProgression(process.env.CLE_PROGRESSION),
  client,
  model: modelPersonnage,
  modelExploration,
  modelInterprete: process.env.INTERPRETER_MODEL || process.env.MODEL || MODELE_PAR_DEFAUT,
  voix,
};

const port = Number(process.env.PORT || 3000);
const app = creerApplication(options);
if (process.argv.includes("--editor")) {
  const portAtelier = Number(process.env.PORT_ATELIER || 3001);
  if (port === portAtelier) throw new Error("PORT et PORT_ATELIER doivent être différents.");
  const atelier = creerApplication({
    ...options, mode: "editeur", portJeu: port, motDePasseAtelier: process.env.MOT_DE_PASSE_ATELIER,
    depotEnquetes: app.locals.depotEnquetes,
  });
  atelier.listen(portAtelier, "127.0.0.1", () => {
    console.log(`Atelier local : http://127.0.0.1:${portAtelier}/editeur/ (utilisateur auteur)`);
  });
}

app.listen(port, "127.0.0.1", () => {
  console.log(`Enquête ASCII : http://127.0.0.1:${port}`);
});

export { app };
