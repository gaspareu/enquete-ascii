import { effacerCarnets, sansSauvegarde } from "./confidentialite.js";
// Le carnet ne lit que ce que le joueur a déjà vu. Les notes ne quittent pas ce navigateur.
const vierge = () => ({ texte: "", liens: [] });
const local = "Notes et rapprochements conservés dans ce navigateur.";
const temporaire = "Stockage indisponible. Vos changements restent sur cette page uniquement.";

function lire(cle) {
  const contenu = JSON.parse(localStorage.getItem(cle));
  if (!contenu) return vierge();
  const texte = typeof contenu.texte === "string" ? contenu.texte.slice(0, 8000) : "";
  const liens = Array.isArray(contenu.liens) ? contenu.liens.filter(paire =>
    Array.isArray(paire) && paire.length === 2 && paire.every(id => typeof id === "string") && paire[0] !== paire[1],
  ) : [];
  return { texte, liens };
}

function ligne(texte) {
  const item = document.createElement("li");
  item.textContent = texte;
  return item;
}

function liste(id, valeurs, vide) {
  document.getElementById(id).replaceChildren(...(valeurs.length ? valeurs : [vide]).map(ligne));
}

function afficherJournal(vue, { historique, objetsConnus, sac }, pistes) {
  const nom = vue.personnage.nom;
  liste("indices", objetsConnus.map(o => sac.includes(o.id) ? o.nom + " (dans le sac)" : o.nom),
    "Fouillez une zone pour découvrir des objets.");
  liste("declarations", historique.filter(t => t.role === "personnage").map(t => t.texte),
    "Aucune déclaration pour le moment.");
  liste("chronologie", historique.map(t => {
    const auteur = t.role === "joueur" ? "Vous" : t.role === "personnage" ? nom : "Scène";
    const lieu = t.contexte?.type === "zone" ? vue.zones[t.contexte.id]?.nom : null;
    return (lieu ? lieu + " · " : "") + auteur + " — " + t.texte;
  }), "Aucun échange.");
  liste("questions-carnet", pistes, "Aucune question suggérée pour le moment.");
}

export function brancherCarnet({ apiBase, obtenirVue, obtenirEtat, obtenirPistes }) {
  const $ = id => document.getElementById(id);
  const dialogue = $("carnet");
  if (!dialogue) return;
  const prive = sansSauvegarde();
  const notes = $("notes"), statut = $("etat-notes");
  const premier = $("indice-a"), second = $("indice-b");
  const cleCourante = () => JSON.stringify(["carnet-v1", apiBase, obtenirVue()?.revision ?? "locale"]);
  let cle, donnees = vierge(), noms = new Map();

  function enregistrer(suite) {
    donnees = suite;
    if (prive) return;
    try {
      localStorage.setItem(cle, JSON.stringify(donnees));
      if (statut.textContent !== local) statut.textContent = local;
    } catch { statut.textContent = temporaire; }
  }

  function afficherLiens() {
    const liste = $("liens");
    liste.replaceChildren();
    for (const paire of donnees.liens) {
      if (!paire.every(id => noms.has(id))) continue;
      const intitule = paire.map(id => noms.get(id)).join(" ↔ ");
      const item = ligne(intitule);
      const retirer = document.createElement("button");
      retirer.type = "button";
      retirer.textContent = "Retirer";
      retirer.setAttribute("aria-label", "Retirer le rapprochement " + intitule);
      retirer.addEventListener("click", () => {
        enregistrer({ ...donnees, liens: donnees.liens.filter(lien => lien !== paire) });
        afficherLiens();
        premier.focus();
      });
      item.append(retirer);
      liste.append(item);
    }
    const a = premier.value, b = second.value;
    $("lier").disabled = a === b || !noms.has(a) || !noms.has(b) ||
      donnees.liens.some(p => p.includes(a) && p.includes(b));
  }

  premier.addEventListener("change", afficherLiens);
  second.addEventListener("change", afficherLiens);
  $("lier").addEventListener("click", () => {
    afficherLiens();
    if ($("lier").disabled) return;
    enregistrer({ ...donnees, liens: [...donnees.liens, [premier.value, second.value]] });
    afficherLiens();
    notes.focus();
  });
  notes.addEventListener("input", () => enregistrer({ ...donnees, texte: notes.value }));

  function effacer() {
    try {
      if (!prive) effacerCarnets(apiBase);
    } catch {
      statut.textContent = "Effacement incomplet. Vérifiez le stockage du navigateur.";
      return;
    }
    donnees = vierge();
    notes.value = "";
    afficherLiens();
    statut.textContent = "Notes et rapprochements effacés.";
  }
  window.addEventListener("enquete:recommencer", effacer);
  $("effacer-notes").addEventListener("click", () => {
    if (window.confirm(prive ? "Effacer les notes de cet onglet ?" : "Effacer les notes et rapprochements de toutes les versions de cette enquête ?")) effacer();
  });
  $("fermer-carnet").addEventListener("click", () => dialogue.close());
  $("btn-carnet").addEventListener("click", () => {
    const vue = obtenirVue();
    if (!vue) return;
    const etat = obtenirEtat();
    afficherJournal(vue, etat, obtenirPistes());
    noms = new Map(etat.objetsConnus.map(o => [o.id, o.nom]));
    $("nombre-indices").textContent = String(noms.size);
    for (const choix of [premier, second]) {
      choix.replaceChildren(...Array.from(noms, ([id, nom]) => new Option(nom, id)));
      choix.disabled = noms.size < 2;
    }
    if (noms.size > 1) second.selectedIndex = 1;
    if (cle !== cleCourante()) {
      cle = cleCourante();
      statut.textContent = prive ? "Notes conservées dans cet onglet uniquement." : local;
      try { donnees = prive ? vierge() : lire(cle); }
      catch { donnees = vierge(); statut.textContent = temporaire; }
    }
    notes.value = donnees.texte;
    afficherLiens();
    dialogue.showModal();
    dialogue.scrollTop = 0;
  });
}
