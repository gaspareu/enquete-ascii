export function allerDiagnostic(path, { etat, application, rendre, annoncer }) {
  const segments = path.replace(/^\$\.?/, "").replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  const racine = segments[0];
  if (racine === "personnage" && etat.enquete.schemaVersion === 2) {
    segments.splice(0, 1, "personnages", Object.keys(etat.enquete.personnages)[0]);
  }
  etat.onglet = ["zones", "plan"].includes(racine) ? "piece" : racine === "objets" ? "objets" :
    ["declencheurs", "preconditions", "conditionsActions"].includes(racine) ? "progression" :
    ["connaissances", "pistesInterrogatoire", "hooksHistoire", "contextesScenes", "faitsHistoire"].includes(racine) ? "dialogue" :
    ["solution", "debrief"].includes(racine) ? "debrief" : "cadre";
  if (racine === "zones" && segments[1]) {
    etat.position = etat.enquete.plan?.placements.find(p => p.type === "zone" && p.reference === segments[1]);
    etat.direction = segments[1];
    etat.deplacement = null;
  }
  if (racine === "objets" && segments[1]) etat.objet = segments[1];
  rendre();
  const cible = [...application.querySelectorAll("[data-path]")].find((item) => {
    const chemin = JSON.parse(item.dataset.path).map(String);
    return chemin.join(".") === segments.join(".");
  });
  const details = cible?.closest("details");
  if (details) details.open = true;
  cible?.focus();
  if (!cible) annoncer(`Section ouverte pour : ${path}`);
}
