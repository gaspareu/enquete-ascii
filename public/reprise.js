import { effacerCarnets, retirerEtVerifier, sansSauvegarde } from "./confidentialite.js";
// Le journal est une copie de lecture. Seuls les reçus et la mémoire vérifiés
// par le serveur peuvent rétablir les objets et les droits du joueur.
import { remplacerEtatPublic } from "./state.js";

const MAX_TOURS = 500;
function tourLisible(tour) {
  return ["personnage", "joueur", "systeme"].includes(tour?.role) &&
    typeof tour.texte === "string" && typeof tour.canal === "string" &&
    typeof tour.contexte?.id === "string";
}

export function creerReprise({ apiBase, didascalies, reperesTours, signaler }) {
  const cle = "enquete:v1:" + apiBase;
  const prive = sansSauvegarde();
  let afficherErreur;
  let revision, alerte = false, actif = false;

  function avertir() {
    if (!alerte) signaler("Sauvegarde locale indisponible. Gardez cette page ouverte.");
    alerte = true;
  }

  function enregistrer(etat, memoireConversation, flux) {
    if (!actif || typeof memoireConversation !== "string") return;
    const historique = etat.historique.slice(-MAX_TOURS).map(tour => ({
      ...tour, repere: reperesTours.get(tour), didascalie: didascalies.get(tour),
    }));
    if (flux?.texte) historique.push({ role:"personnage", texte:flux.texte, canal:etat.personnageId,
      contexte:etat.contexte, didascalie:flux.didascalie });
    try {
      localStorage.setItem(cle, JSON.stringify({
        revision, historique:historique.slice(-MAX_TOURS), contexte:etat.contexte, recus:etat.recus, memoireConversation,
      }));
    } catch { avertir(); }
  }

  async function restaurer(vue, initial) {
    if (prive || vue.orchestration !== "scenes" || !vue.revision) return;
    revision = vue.revision;
    actif = true;
    let brut;
    try { brut = localStorage.getItem(cle); }
    catch { avertir(); return; }
    if (!brut) return;
    let sauvegarde;
    try { sauvegarde = JSON.parse(brut); } catch { /* format illisible */ }
    if (sauvegarde?.revision !== revision) {
      signaler("Sauvegarde illisible ou version différente. Nouvelle partie.");
      return;
    }
    const { historique, contexte, recus, memoireConversation } = sauvegarde;
    if (!Array.isArray(historique) || historique.length > MAX_TOURS || !historique.every(tourLisible) ||
        !Array.isArray(recus) || typeof memoireConversation !== "string") {
      signaler("Sauvegarde illisible. Nouvelle partie.");
      return;
    }
    const reponse = await fetch(apiBase + "/reprise", {
      method:"POST", headers:{ "Content-Type":"application/json" },
      body: JSON.stringify({ contexte, recus, memoireConversation }),
    });
    if (reponse.status === 400) {
      signaler("La sauvegarde n’est plus valide. Nouvelle partie.");
      return;
    }
    if (!reponse.ok) throw new Error("Reprise indisponible");
    const { etatPublic, pistes } = await reponse.json();
    for (const tour of historique) {
      if (typeof tour.repere === "string") reperesTours.set(tour, tour.repere);
      if (typeof tour.didascalie === "string") didascalies.set(tour, tour.didascalie);
    }
    const etat = remplacerEtatPublic({ ...initial, historique, contexte, recus }, etatPublic);
    return { etat, memoireConversation, pistes };
  }

  function recommencer() {
    if (!prive) {
      try {
        effacerCarnets(apiBase);
        retirerEtVerifier(cle);
      } catch {
        afficherErreur();
        return;
      }
    }
    actif = false;
    location.reload();
  }
  async function initialiser(vue, etat, { elAccuser, bouton, ouvrirModale, fermerModale }) {
    afficherErreur = () => ouvrirModale("Effacement incomplet. Vérifiez le stockage du navigateur.", [
      ["Réessayer", recommencer], ["Fermer", fermerModale],
    ]);
    if (prive) {
      signaler("Partie sans sauvegarde. Le journal et les notes restent dans cet onglet.");
      elAccuser.after(bouton("Recommencer", () => ouvrirModale("Abandonner cette partie sans sauvegarde ?", [
        ["Annuler", fermerModale], ["Recommencer", recommencer],
      ])));
      return;
    }
    try {
      const partie = await restaurer(vue, etat);
      if (actif) elAccuser.after(bouton("Recommencer", () => ouvrirModale("Effacer la partie et les notes de toutes les versions de cette enquête sur ce navigateur ?", [
        ["Annuler", fermerModale], ["Effacer et recommencer", recommencer],
      ])));
      return partie;
    } catch {
      ouvrirModale("Impossible de vérifier la sauvegarde. Réessayez sans perdre votre partie.", [
        ["Réessayer", () => location.reload()], ["Effacer et recommencer", recommencer],
      ]);
      return { indisponible: true };
    }
  }

  return { enregistrer, initialiser, recommencer };
}
