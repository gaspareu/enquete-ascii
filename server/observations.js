// La demande sert seulement à classer des phrases d’ambiance déjà autorisées.
// Les clés des détails sont utiles même quand leur nom ne figure pas dans le texte.
const MOTS_COURANTS = new Set([
  "les", "des", "une", "est", "sur", "sous", "dans", "avec", "par", "qui", "que",
  "elle", "lui", "son", "ses", "ces", "cette", "cet", "pour", "sont", "quoi",
  "quel", "quelle", "comme", "depuis", "quand", "peut", "tout", "aux", "pas",
]);

function mots(texte) {
  const motsBruts = texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z]{3,}/g) ?? [];
  return new Set(motsBruts.map(mot => mot.length > 4 ? mot.replace(/s$/, "") : mot)
    .filter(mot => !MOTS_COURANTS.has(mot)));
}

function choisirDetail(observations, question, angle, examenNumero) {
  const details = Object.entries(observations).filter(([, texte]) => typeof texte === "string" && texte.trim());
  if (!details.length) return;
  const demande = mots(question);
  const score = (texte) => [...mots(texte)].filter(mot => demande.has(mot)).length;
  const candidats = details.map(([cle, texte]) => ({ texte, nom: score(cle), contenu: score(texte) }));
  candidats.sort((a, b) => b.nom - a.nom || b.contenu - a.contenu);
  const premier = candidats[0];
  if (premier.nom || premier.contenu) return premier.texte;
  if (question && ["date", "cause", "identite"].includes(angle)) return;
  const index = Number.isInteger(examenNumero) && examenNumero > 0 ? (examenNumero - 1) % details.length : 0;
  return details[index][1];
}

export function composerObservation({
  texteVisible,
  observations = {},
  limites = {},
  angle = "aspect",
  examenNumero = 1,
  question = "",
}) {
  const phrases = [texteVisible, choisirDetail(observations, question, angle, examenNumero)];
  if (Object.hasOwn(limites, angle) && typeof limites[angle] === "string" && limites[angle].trim()) {
    phrases.push(limites[angle]);
  } else if (["date", "cause", "identite"].includes(angle)) {
    phrases.push("Cette observation n’apporte pas de précision certaine sur ce point.");
  }
  return phrases.filter(Boolean).join("\n");
}
