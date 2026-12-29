import { normaliserPlan, MAX_AXE } from "./contrat-plan.js";
import { horsGrille, liensZone, modifierPlan, occupant } from "./plan.js";
import { champsPersonnage, champsZone } from "./sections-scene.js";
import { bouton, element, titre, zoneAide } from "./ui.js";

function dimension(nom, valeur) {
  const champ = element("label", nom === "colonnes" ? "Colonnes" : "Lignes", "champ");
  const entree = element("input");
  Object.assign(entree, { type: "number", min: 1, max: MAX_AXE, value: valeur, id: "plan-" + nom });
  champ.append(entree);
  return champ;
}

function positionBouton(casePlan) {
  return { x: Number(casePlan.dataset.x), y: Number(casePlan.dataset.y) };
}

function nommer(casePlan, p, nom) {
  const { x, y } = positionBouton(casePlan);
  const genre = p?.type === "personnage" ? "Personnage" : p?.reference;
  casePlan.textContent = p ? genre + " · " + (nom || "À nommer") : "+";
  casePlan.setAttribute("aria-label", `Colonne ${x + 1}, ligne ${y + 1} · ${p ? casePlan.textContent : "Libre"}`);
}

function grille({ plan, personnages, zones }, selection, lectureSeule) {
  const grille = element("div", "", "plan");
  grille.style.setProperty("--colonnes", plan.colonnes);
  const occupees = new Map(plan.placements.map(p => [p.y * plan.colonnes + p.x, p]));
  for (let i = 0; i < plan.colonnes * plan.lignes; i++) {
    const x = i % plan.colonnes, y = Math.floor(i / plan.colonnes);
    const p = occupees.get(i);
    const perso = p?.type === "personnage";
    const fiche = p && (perso ? personnages : zones)[p.reference];
    const casePlan = bouton("", "plan-case", { x, y });
    nommer(casePlan, p, fiche?.nom);
    casePlan.setAttribute("aria-pressed", String(x === selection.x && y === selection.y));
    casePlan.draggable = Boolean(p && !lectureSeule);
    casePlan.className = p?.type ?? "libre";
    grille.append(casePlan);
  }
  grille.addEventListener("keydown", event => {
    const delta = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const { x, y } = positionBouton(event.target);
    grille.querySelector(`[data-x="${x + delta[0]}"][data-y="${y + delta[1]}"]`)?.focus();
  });
  return grille;
}

function rendreReserve(source, references, panneau, commande) {
  panneau.append(titre("Zones en réserve", 3), zoneAide("Pour publier, replacez ces zones sur une case libre ou supprimez-les après avoir résolu leurs liens."));
  for (const reference of references) {
    const ligne = element("div", "", "actions");
    const liens = liensZone(source, reference);
    ligne.append(element("strong", source.zones[reference].nom || reference),
      commande("Replacer " + reference, "replacer", { action: "placer", type: "zone", reference }));
    if (liens.length) ligne.append(zoneAide("Liens à modifier avant suppression — " + liens.join(", ")));
    else ligne.append(commande("Supprimer " + reference, "supprimer", { action: "supprimer", reference }));
    panneau.append(ligne);
  }
}

export function rendrePiece(enquete, { etat, rendre, modifier, lectureSeule }) {
  const principal = element("section", "", "panneau plan-auteur");
  principal.append(titre("Plan de l’enquête"));
  let source;
  try { source = normaliserPlan(etat.enquete); }
  catch (erreur) {
    principal.append(zoneAide(erreur.message + " Vérifiez les identifiants dans Cadre."));
    return { principal };
  }
  const { plan } = source;
  const position = etat.position ?? plan.placements.find(p => p.type === "zone" && p.reference === etat.direction)
    ?? { x: 0, y: 0 };
  const selection = occupant(plan, position);
  etat.direction = selection?.type === "zone" ? selection.reference : "";
  const cases = grille(source, position, lectureSeule);
  const message = element("p", "", "erreur-plan");
  message.setAttribute("role", "alert");
  const dimensions = element("div", "", "actions");
  let glissement;

  function agir(operation, cible = position) {
    try {
      if (operation.action === "supprimer" && !window.confirm("Supprimer définitivement la fiche, les textes et l’illustration de la zone " + operation.reference + " ?")) return;
      if (lectureSeule && operation.action !== "selection") return;
      const avant = etat.enquete;
      const apres = operation.action === "selection" ? avant : modifierPlan(avant, { ...cible, ...operation });
      etat.position = horsGrille(cible, apres.plan ?? plan) ? { x: 0, y: 0 } : { x: cible.x, y: cible.y };
      etat.deplacement = null;
      if (operation.action === "supprimer" && operation.reference === etat.generation.direction) {
        etat.generation = { ouverte: false };
      }
      if (avant === apres) rendre();
      else modifier(apres, true);
      document.querySelector('.plan [aria-pressed="true"]')?.focus();
    } catch (erreur) {
      message.textContent = erreur.message;
      if (operation.action === "taille") {
        for (const bouton of cases.querySelectorAll("button")) {
          const p = occupant(plan, positionBouton(bouton));
          bouton.setAttribute("aria-invalid", String(Boolean(p && horsGrille(p, operation))));
        }
      }
    }
  }

  function commande(libelle, nom, operation) {
    const choix = bouton(libelle, "plan-" + nom);
    choix.addEventListener("click", () => agir(operation));
    if (operation.action === "placer") {
      choix.draggable = true;
      choix.addEventListener("dragstart", event => {
        glissement = operation;
        event.dataTransfer.setData("text/plain", libelle);
      });
    }
    return choix;
  }

  cases.addEventListener("click", event => {
    const casePlan = event.target.closest("button");
    if (casePlan) agir(etat.deplacement ? { action: "deplacer", depuis: etat.deplacement } : { action: "selection" }, positionBouton(casePlan));
  });
  if (!lectureSeule) {
    const colonnes = dimension("colonnes", plan.colonnes), lignes = dimension("lignes", plan.lignes);
    const appliquer = bouton("Appliquer", "plan-taille");
    appliquer.addEventListener("click", () => agir({ action: "taille",
      colonnes: colonnes.lastChild.valueAsNumber, lignes: lignes.lastChild.valueAsNumber }));
    dimensions.append(colonnes, lignes, appliquer);
    const palette = element("div", "", "actions");
    const personnage = commande("+ Personnage", "personnage", { action: "placer", type: "personnage" });
    personnage.disabled = plan.placements.some(p => p.type === "personnage");
    palette.append(personnage, commande("+ Zone", "zone", { action: "placer", type: "zone" }));
    if (selection) {
      const deplacer = bouton(etat.deplacement ? "Annuler le déplacement" : "Déplacer ou échanger", "plan-deplacer");
      deplacer.addEventListener("click", () => {
        etat.deplacement = etat.deplacement ? null : position;
        rendre();
        document.querySelector('.plan [aria-pressed="true"]')?.focus();
      });
      palette.append(deplacer, commande("Retirer du plan", "retirer", { action: "retirer" }));
    }
    principal.append(dimensions, zoneAide(etat.deplacement ? "Choisissez la destination. Une case occupée échangera sa place avec la sélection."
      : "Sélectionnez une case libre puis ajoutez un élément, ou glissez-le sur la grille. Retirer conserve la fiche et ses liens."), palette);
    if (!personnage.disabled) principal.append(zoneAide("Placez le personnage pour pouvoir publier."));
    cases.addEventListener("dragstart", event => {
      glissement = { action: "deplacer", depuis: positionBouton(event.target) };
      event.dataTransfer.setData("text/plain", event.target.textContent);
    });
    principal.addEventListener("dragend", () => { glissement = null; });
    cases.addEventListener("dragover", event => { if (glissement) event.preventDefault(); });
    cases.addEventListener("drop", event => {
      if (!glissement || !event.target.matches("button")) return;
      event.preventDefault();
      agir(glissement, positionBouton(event.target));
      glissement = null;
    });
  }
  principal.append(message, cases);
  const places = new Set(plan.placements.filter(p => p.type === "zone").map(p => p.reference));
  const reserve = Object.keys(source.zones).filter(id => !places.has(id));
  if (reserve.length && !lectureSeule) rendreReserve(source, reserve, principal, commande);
  if (selection?.type === "personnage") principal.append(champsPersonnage(enquete), bouton("Réglages de dialogue", "etape", { section: "dialogue" }));
  if (selection?.type === "zone") principal.append(champsZone(enquete, selection.reference, etat.generation, lectureSeule));
  principal.addEventListener("input", ({ target }) => {
    if (selection && target.dataset.path && JSON.parse(target.dataset.path).at(-1) === "nom") {
      nommer(cases.querySelector('[aria-pressed="true"]'), selection, target.value);
    }
  });
  return { principal };
}
