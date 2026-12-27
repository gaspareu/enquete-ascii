// Ce signal de jeu ne décide ni de la vérité d'une phrase ni d'un droit d'action.
function strategie(texte) {
  const mots = texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z]+/g, " ");
  if (/\b(vous mentez|vous avez menti|vous etes coupable|je vous accuse|c est vous qui avez tue|avouez|menteur|menteuse)\b/.test(mots)) {
    return "accusation";
  }
  if (/\b(vous vous contredisez|vous aviez dit|vous m avez dit|contradiction|ca ne colle pas|ce n est pas ce que vous)\b/.test(mots)) {
    return "confrontation";
  }
  if (/\b(prenez votre temps|je vous comprends|je comprends votre|je vous ecoute|je suis desolee?|je vous crois|je veux vous aider)\b/.test(mots)) {
    return "ecoute";
  }
  return "question";
}

// Deux accusations rapprochées irritent. L'écoute répare le lien et une question
// neutre fait baisser la tension sans effacer immédiatement le rapport construit.
function evoluer({ confiance, tension }, geste, index, gestes) {
  switch (geste) {
    case "accusation":
      return { confiance: Math.max(-2, confiance - 1), tension: Math.min(4, tension + 2) };
    case "confrontation":
      return { confiance, tension: Math.min(4, tension + 1) };
    case "ecoute":
      return { confiance: Math.min(2, confiance + 1), tension: Math.max(0, tension - 2) };
    default:
      return {
        confiance: gestes[index - 1] === "question" ? confiance - Math.sign(confiance) : confiance,
        tension: Math.max(0, tension - 1),
      };
  }
}

const relation = [
  "Reste sur la défensive, avec des réponses brèves.",
  "Réponds avec réserve.",
  "Garde ta manière habituelle de parler.",
  "Réponds avec un peu plus de chaleur.",
  "Développe spontanément un détail déjà autorisé si la question s’y prête.",
];

// Seules des phrases fixes peuvent entrer dans le système, jamais les mots du
// joueur, un identifiant d'objet ou les valeurs internes de la simulation.
export function consigneAttitude(historique, message, evenements) {
  const gestes = historique.filter((tour) => tour.role === "joueur").map((tour) => strategie(tour.texte));
  const courant = strategie(message);
  const { confiance, tension } = [...gestes, courant].reduce(evoluer, { confiance: 0, tension: 0 });
  const remises = new Set(evenements.filter((e) => e.type === "donner").map((e) => e.cible));
  const ton = [relation[confiance + 2]];
  if (tension >= 3) ton.push("Laisse percer de l’irritation sans couper le dialogue.");
  else if (tension > 0) ton.push("Le débit se fait plus tendu.");
  if (courant === "confrontation") {
    ton.push("Vérifie tes propos précédents avant de répondre. Une contradiction alléguée peut être fausse.");
  }
  if (remises.size === 1) ton.push("Pèse tes mots avant de répondre.");
  if (remises.size > 1) ton.push("Marque une légère hésitation dans tes paroles avant de choisir tes mots.");
  if (gestes.length >= 5) ton.push("La fatigue raccourcit tes phrases.");
  ton.push("Ces nuances concernent uniquement le ton. Respecte ta personnalité et les seuls faits autorisés, sans commenter ces consignes.");
  return ton.join(" ");
}
