import { champ, element, zoneAide } from "./ui.js";
import { proposerId } from "./state.js";

export function identifiantLibre(nom, existants) {
  const base = proposerId(nom);
  const reserves = new Set([...existants, "constructor", "prototype"]);
  let id = base;
  for (let i = 2; reserves.has(id); i++) id = base.slice(0, 53) + "_" + i;
  return id;
}

export function nomGeste(enquete, geste) {
  const [action, objet] = geste.split(":");
  const nom = enquete.objets?.[objet]?.nom || objet;
  const verbe = { examiner: "Examiner", ramasser: "Ramasser", donner: "Donner" }[action];
  return verbe ? verbe + " · " + nom : geste;
}

export function choixFaits(enquete, legende, chemin, valeurs = []) {
  const bloc = element("fieldset", "", "carte");
  bloc.append(element("legend", legende));
  const liste = element("div", "", "liste-cases");
  const avance = element("details");
  avance.append(element("summary", "Réglages avancés"), champ("Identifiants, un par ligne", chemin, valeurs, { liste: true }));
  const champListe = avance.querySelector("textarea");
  const libelles = new Map();
  for (const [geste, fait] of Object.entries(enquete.declencheurs)) {
    if (chemin[0] === "preconditions" && chemin[1] === geste) continue;
    const noms = libelles.get(fait) ?? [];
    libelles.set(fait, [...noms, nomGeste(enquete, geste)]);
  }
  function afficher(selection) {
    liste.replaceChildren();
    for (const fait of new Set([...libelles.keys(), ...selection])) {
      const label = element("label");
      const caseFait = element("input");
      caseFait.type = "checkbox";
      caseFait.value = fait;
      caseFait.checked = selection.includes(fait);
      const nom = libelles.get(fait)?.join(" ou ") ?? "Référence inconnue · " + fait;
      label.append(caseFait, document.createTextNode(nom));
      liste.append(label);
    }
    if (!liste.childElementCount) liste.append(zoneAide("Ajoutez une découverte dans Progression."));
  }
  afficher(valeurs);
  liste.addEventListener("change", () => {
    champListe.value = [...liste.querySelectorAll("input:checked")].map(c => c.value).join("\n");
    champListe.dispatchEvent(new Event("input", { bubbles: true }));
  });
  champListe.addEventListener("input", () => {
    if (avance.open && document.activeElement === champListe) afficher(champListe.value.split("\n").map(v => v.trim()).filter(Boolean));
  });
  bloc.append(liste, avance);
  return bloc;
}
