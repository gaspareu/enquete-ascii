import { api } from "./api.js";

function diagnostic(erreur) {
  if (erreur.status === 409) return "Conflit de versions";
  if ([401, 403].includes(erreur.status)) return "Session expirée";
  return navigator.onLine === false ? "Hors connexion" : "Échec de l’enregistrement";
}

export function creerSauvegarde({ etat, annoncer, mettreAJourStatut, rendre }) {
  let minuterie;

  function initialiser() {
    clearTimeout(minuterie);
    etat.statutEnregistre = etat.enquete.statut;
    etat.enregistrement = false;
    etat.echec = "";
    programmer();
  }

  function programmer() {
    clearTimeout(minuterie);
    if (!etat.sale || etat.echec || etat.enregistrement || etat.statutEnregistre === "prete") return;
    if (!etat.enquete || etat.enquete.id === "helene" || !etat.revision) return;
    const session = etat.session;
    minuterie = setTimeout(() => {
      if (etat.session === session && etat.sale) enregistrer();
    }, 900);
  }

  async function enregistrer() {
    const { enquete: soumis, session, revision } = etat;
    if (!soumis || etat.enregistrement || !etat.sale || soumis.id === "helene") return;
    clearTimeout(minuterie);
    etat.enregistrement = true;
    etat.echec = "";
    mettreAJourStatut();
    try {
      const sauvegarde = await api("/api/editeur/enquetes/" + encodeURIComponent(soumis.id), {
        method: "PUT", headers: { "Content-Type": "application/json", "X-Editor-Revision": revision },
        body: JSON.stringify(soumis),
      });
      if (etat.session !== session) return;
      if (!sauvegarde.revision || sauvegarde.enquete?.id !== soumis.id) throw new Error("Confirmation invalide.");
      etat.revision = sauvegarde.revision;
      etat.statutEnregistre = sauvegarde.enquete.statut;
      etat.resultats = null;
      if (etat.enquete === soumis) {
        etat.enquete = sauvegarde.enquete;
        etat.sale = false;
        // Aucun formulaire de saisie ne doit être recréé en cours de frappe.
        if (etat.onglet === "tester") rendre();
        annoncer("Brouillon enregistré.");
      } else {
        annoncer("Brouillon enregistré. Des modifications plus récentes restent à enregistrer.");
      }
    } catch (erreur) {
      if (etat.session !== session) return;
      etat.echec = diagnostic(erreur);
      annoncer(etat.echec + ". " + erreur.message, true);
    } finally {
      if (etat.session === session) {
        etat.enregistrement = false;
        mettreAJourStatut();
        programmer();
      }
    }
  }

  return { initialiser, programmer, enregistrer };
}
