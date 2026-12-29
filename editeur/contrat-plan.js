// Adaptation privée du JSON. La validité du plan ne garantit pas la jouabilité.
export const VERSION_SCHEMA = 1;
export const DIRECTIONS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
export const ID_SUR = /^[a-z][a-z0-9_-]{0,63}$/;

export function estFormatHistorique(enquete) {
  return enquete?.schemaVersion === VERSION_SCHEMA &&
    !Object.hasOwn(enquete, "plan") && !Object.hasOwn(enquete, "personnages");
}

export const VERSION_PLAN = 2;
export const MAX_AXE = 64;
const GRILLE = ["NO", "N", "NE", "O", null, "E", "SO", "S", "SE"];

function dictionnaire(valeur, champ) {
  if (!valeur || typeof valeur !== "object" || Array.isArray(valeur)) {
    throw new TypeError(`${champ} : dictionnaire attendu.`);
  }
  return valeur;
}

function adapterHistorique(enquete) {
  if (!estFormatHistorique(enquete)) {
    throw new TypeError("Champs du schéma 2 interdits dans le schéma 1.");
  }
  const { personnage, zones = {}, ...reste } = enquete;
  dictionnaire(zones, "zones");
  if (Object.keys(zones).some(id => !DIRECTIONS.includes(id))) throw new TypeError("Direction inconnue.");
  if (enquete.statut === "prete" && Object.keys(zones).length !== DIRECTIONS.length) {
    throw new TypeError("Huit directions attendues en schéma 1 prêt.");
  }
  if (personnage !== undefined) dictionnaire(personnage, "personnage");
  const { id = "laurent", ...contenu } = personnage ?? {};
  if (typeof id !== "string") throw new TypeError("Identifiant de personnage invalide.");
  const placements = GRILLE.flatMap((direction, i) => {
    const position = { x: i % 3, y: Math.floor(i / 3) };
    if (direction === null) return personnage ? [{ type: "personnage", reference: id, ...position }] : [];
    return Object.hasOwn(zones, direction) ? [{ type: "zone", reference: direction, ...position }] : [];
  });
  return {
    ...reste, schemaVersion: VERSION_PLAN, zones, personnages: personnage ? { [id]: contenu } : {},
    plan: { colonnes: 3, lignes: 3, placements },
  };
}

function verifierEntites(entites, type) {
  for (const [id, valeur] of Object.entries(dictionnaire(entites, type))) {
    const historique = type === "zone" && DIRECTIONS.includes(id);
    if ((!historique && !ID_SUR.test(id)) || ["constructor", "prototype"].includes(id)) {
      throw new TypeError(`${type} : identifiant invalide.`);
    }
    dictionnaire(valeur, type);
    if (type === "personnage" && Object.hasOwn(valeur, "id")) {
      throw new TypeError("Seule la clé du personnage définit son identifiant.");
    }
  }
}

function verifierPlacements({ plan, personnages, zones }, complet) {
  const { colonnes, lignes, placements } = dictionnaire(plan, "plan");
  for (const [axe, taille] of Object.entries({ colonnes, lignes })) {
    if (!Number.isInteger(taille) || taille < 1 || taille > MAX_AXE) {
      throw new TypeError(`plan.${axe} : entier de 1 à ${MAX_AXE} attendu.`);
    }
  }
  if (!Array.isArray(placements) || placements.length > colonnes * lignes) {
    throw new TypeError("Liste de placements invalide ou trop longue.");
  }

  const cases = new Set();
  const entites = new Set();
  for (const [i, placement] of placements.entries()) {
    const path = `plan.placements.${i}`;
    const { type, reference, x, y } = dictionnaire(placement, path);
    if (Object.keys(placement).some(cle => !["type", "reference", "x", "y"].includes(cle))) {
      throw new TypeError(`${path} : champ supplémentaire interdit.`);
    }
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= colonnes || y >= lignes) {
      throw new TypeError(`${path} : coordonnées invalides.`);
    }
    const registre = type === "zone" ? zones : type === "personnage" ? personnages : null;
    if (!registre || typeof reference !== "string" || !Object.hasOwn(registre, reference)) {
      throw new TypeError(`${path} : type ou référence inconnu.`);
    }
    const position = y * colonnes + x;
    const cle = `${type}:${reference}`;
    if (cases.has(position)) throw new TypeError(`${path} : case occupée.`);
    if (entites.has(cle)) throw new TypeError(`${path} : entité déjà placée.`);
    cases.add(position);
    entites.add(cle);
  }
  if (complet && entites.size !== Object.keys(zones).length + 1) {
    throw new TypeError("Toutes les entités doivent être placées.");
  }
}

export function planPublic({ colonnes, lignes, placements }) {
  return {
    colonnes, lignes,
    placements: placements.map(({ type, reference, x, y }) => ({ type, reference, x, y })),
  };
}

export function normaliserPlan(source, { exigerComplet = false } = {}) {
  const enquete = source?.schemaVersion === VERSION_SCHEMA ? adapterHistorique(source) : source;
  if (enquete?.schemaVersion !== VERSION_PLAN) throw new TypeError("Version de schéma inconnue.");
  if (Object.hasOwn(enquete, "personnage")) throw new TypeError("Champ personnage interdit en schéma 2.");
  verifierEntites(enquete.personnages, "personnage");
  verifierEntites(enquete.zones, "zone");
  if (!["brouillon", "prete"].includes(enquete.statut)) throw new TypeError("Statut inconnu.");
  const complet = exigerComplet || enquete.statut === "prete";
  const nombre = Object.keys(enquete.personnages).length;
  if (nombre > 1 || (complet && nombre !== 1)) throw new TypeError("Un seul personnage attendu.");
  verifierPlacements(enquete, complet);
  return enquete;
}
