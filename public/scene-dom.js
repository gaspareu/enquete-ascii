import { observerZone, observerPersonnage } from "./state.js";
import { artInterlocuteur } from "./render.js";
import { imagePourEmotion } from "./emotion.js";
export function creerRenduScenes({ obtenirVue, obtenirEtat, modifierEtat, obtenirEmotion,
  elPortrait, elPortraitImage, elIllustration, elIllustrationImage, elVisuel, elPlan,
  mettreAJourPlaceholder, rendrePistes, narration, naviguerScene }) {
function rendrePerso() {
  const vue = obtenirVue(); let etat = obtenirEtat();
  etat = observerPersonnage(etat); modifierEtat(etat);
  elIllustration.classList.add("cache");
  elIllustrationImage.removeAttribute("src");
  const portrait = imagePourEmotion(vue.personnage.portraits ?? {}, obtenirEmotion());
  if (!portrait) {
    elPortrait.classList.add("cache");
    elPortraitImage.removeAttribute("src");
    elVisuel.classList.remove("cache");
    elVisuel.textContent = artInterlocuteur(vue.personnage);
  } else {
    elVisuel.classList.add("cache");
    elPortraitImage.src = portrait;
    elPortraitImage.alt = `Portrait de ${vue.personnage.nom}`;
    elPortrait.classList.remove("cache");
  }
  mettreAJourPlaceholder();
  rendrePistes();
  rendrePlan();
}

function ouvrirZone(id) {
  const vue = obtenirVue(); let etat = obtenirEtat();
  const zone = vue.zones[id];
  if (!zone) return;
  const changement = etat.contexte.type !== "zone" || etat.contexte.id !== id;
  etat = observerZone(etat, id); modifierEtat(etat);
  if (changement && vue.orchestration !== "scenes") {
    narration(`Vous observez ${zone.article ?? "la"} ${zone.nom}.`);
  }
  elPortrait.classList.add("cache");
  elPortraitImage.removeAttribute("src");
  if (!zone.illustration) {
    elIllustration.classList.add("cache");
    elVisuel.classList.remove("cache");
    elVisuel.textContent = zone.description;
  } else {
    elVisuel.classList.add("cache");
    elIllustrationImage.src = zone.illustration;
    elIllustrationImage.alt = `Illustration pixel art : ${zone.description}`;
    elIllustration.classList.remove("cache");
  }
  mettreAJourPlaceholder();
  rendrePistes();
  rendrePlan();
}

// La vue est fixe pour toute la partie. Conserver les boutons préserve le
// focus et les défilements quand le serveur confirme une nouvelle scène.
let cases;
function rendrePlan() {
  const { contexte, personnageId } = obtenirEtat();
  const vue = obtenirVue();
  if (!cases) {
    if (vue.plan) {
      elPlan.classList.add("libre");
      elPlan.style.setProperty("--colonnes", vue.plan.colonnes);
      elPlan.style.setProperty("--lignes", vue.plan.lignes);
    }
    const placements = vue.plan
      ? [...vue.plan.placements].sort((a, b) => a.y - b.y || a.x - b.x)
      : planClassique(personnageId);
    cases = placements.map(({ type, reference: id, x, y }) => {
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = "case";
      const perso = type === "personnage";
      const cible = perso ? vue.personnage : vue.zones[id];
      if (vue.plan) {
        bouton.style.gridColumn = String(x + 1);
        bouton.style.gridRow = String(y + 1);
      }
      if (!cible) {
        bouton.textContent = "·";
        bouton.disabled = true;
      } else {
        const nom = perso || vue.plan ? cible.nom : id;
        bouton.textContent = nom;
        if (perso) bouton.classList.add("centre");
        const libelle = perso ? "Personnage" : vue.plan ? "Zone" : "Zone " + id;
        bouton.setAttribute("aria-label", libelle + " · " + cible.nom);
        bouton.addEventListener("click", () => {
          if (vue.orchestration === "scenes") return naviguerScene({ type, id });
          if (perso) rendrePerso();
          else ouvrirZone(id);
        });
      }
      elPlan.append(bouton);
      return { bouton, type, id };
    });
  }
  for (const { bouton, type, id } of cases) {
    const active = contexte.type === type && contexte.id === id;
    const nouvelleScene = active && !bouton.classList.contains("active");
    bouton.classList.toggle("active", active);
    if (vue.plan && nouvelleScene) {
      // Garder le dialogue en place, même si la destination est loin dans la grille.
      const cadre = elPlan.getBoundingClientRect();
      const caseActive = bouton.getBoundingClientRect();
      if (caseActive.left < cadre.left) elPlan.scrollLeft += caseActive.left - cadre.left;
      else if (caseActive.right > cadre.right) elPlan.scrollLeft += caseActive.right - cadre.right;
      if (caseActive.top < cadre.top) elPlan.scrollTop += caseActive.top - cadre.top;
      else if (caseActive.bottom > cadre.bottom) elPlan.scrollTop += caseActive.bottom - cadre.bottom;
    }
    if (active) bouton.setAttribute("aria-current", "location");
    else bouton.removeAttribute("aria-current");
  }
}

return { rendrePerso, ouvrirZone, rendrePlan };
}

function planClassique(personnageId) {
  return ["NO", "N", "NE", "O", null, "E", "SO", "S", "SE"].map(direction =>
    direction ? { type: "zone", reference: direction } : { type: "personnage", reference: personnageId });
}
