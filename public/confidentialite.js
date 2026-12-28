export function sansSauvegarde() {
  return new URLSearchParams(location.search).get("prive") === "1";
}

export function retirerEtVerifier(cle) {
  localStorage.removeItem(cle);
  if (localStorage.getItem(cle) !== null) throw new Error("Effacement non confirmé.");
}

// Collecter les clés avant suppression pour ne pas décaler les indices.
export function effacerCarnets(apiBase) {
  const cles = [];
  for (let i = 0; i < localStorage.length; i++) {
    const cle = localStorage.key(i);
    let parties;
    try { parties = JSON.parse(cle); } catch { continue; }
    if (Array.isArray(parties) && parties[0] === "carnet-v1" && parties[1] === apiBase) cles.push(cle);
  }
  cles.forEach(retirerEtVerifier);
}
