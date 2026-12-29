// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { creerEnqueteVide } from "../editeur/state.js";

const choix = action => document.querySelector('[data-action="' + action + '"]');
const onglet = nom => document.querySelector('[data-tab="' + nom + '"]').click();
const saisir = (champ, valeur) => {
  champ.value = valeur;
  champ.dispatchEvent(new Event("input", { bubbles: true }));
};
const attendre = () => vi.advanceTimersByTimeAsync(1500);
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
async function ouvrir(statut = "brouillon", erreur = 0) {
  vi.resetModules();
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="annonce"></div><div id="application"></div>';
  const enquete = { ...creerEnqueteVide("Quai", "quai"), statut };
  const envois = [];
  vi.stubGlobal("fetch", vi.fn(async (url, opts) => {
    const rep = (contenu, status = 200) => ({ status, ok: status < 400, json: async () => contenu });
    if (url.endsWith("/session")) return rep({ jeton:"jeton", origineJeu:"http://127.0.0.1:3500" });
    if (url.endsWith("/enquetes")) return rep({ enquetes:[enquete] });
    if (opts.method === "PUT") {
      envois.push(opts);
      if (erreur) return rep({erreur:"Refus"}, erreur);
      return rep({ enquete:JSON.parse(opts.body), revision:"v2" });
    }
    return rep({ enquete, revision:"v1" });
  }));
  await import("../editeur/editor.js");
  await vi.advanceTimersByTimeAsync(0);
  choix("ouvrir").click(); await vi.advanceTimersByTimeAsync(0);
  return envois;
}

test("un auteur crée une révélation à partir du nom de l’objet", async () => {
  const envois = await ouvrir();
  onglet("objets");
  saisir(document.querySelector("#nouvel-objet"), "Clé dorée");
  choix("ajouter-objet").click();
  onglet("progression");
  document.querySelector("#nouveau-declencheur-objet").value = "cle_doree";
  choix("ajouter-declencheur").click();
  onglet("dialogue");
  choix("ajouter-connaissance").click();
  const caseIndice = document.querySelector("fieldset input[type=checkbox]");
  expect(caseIndice.closest("label").textContent).toContain("Clé dorée");
  caseIndice.click();
  await attendre();
  expect(envois).toHaveLength(1);
  const copie = JSON.parse(envois[0].body);
  expect(copie.objets.cle_doree.nom).toBe("Clé dorée");
  expect(copie.connaissances[0].id).toBeTruthy();
  expect(copie.connaissances[0].requiert).toEqual([copie.declencheurs["examiner:cle_doree"]]);
});

test("une pause déclenche une écriture révisée sans déplacer la saisie", async () => {
  const envois = await ouvrir();
  const titre = document.querySelector("#champ-titre");
  titre.focus();
  saisir(titre, "A"); saisir(titre, "AB");
  await attendre();
  expect(envois).toHaveLength(1);
  expect(envois[0].headers["X-Editor-Revision"]).toBe("v1");
  expect(document.activeElement).toBe(titre);
  saisir(titre, "ABC"); await attendre();
  expect(envois[1].headers["X-Editor-Revision"]).toBe("v2");
});

test.each([[409, "Conflit"], [401, "Session"], [503, "Échec"]])("une erreur %i suspend l’automatisme", async (code, texte) => {
  const envois = await ouvrir("brouillon", code);
  const titre = document.querySelector("#champ-titre");
  saisir(titre, "A"); await attendre();
  saisir(titre, "B"); await attendre();
  expect(envois).toHaveLength(1);
  expect(document.querySelector("#etat-brouillon").textContent).toContain(texte);
  expect(choix("enregistrer").disabled).toBe(false);
  expect(titre.value).toBe("B");
});

test("un lien local de jeu sans jeton et aucune dépublication automatique", async () => {
  const envois = await ouvrir("prete");
  onglet("tester");
  expect(document.querySelector('a[href="http://127.0.0.1:3500/jouer/quai"]').href).toBe("http://127.0.0.1:3500/jouer/quai");
  onglet("cadre");
  saisir(document.querySelector("#champ-titre"), "Titre modifié"); await attendre();
  expect(envois).toHaveLength(0);
});

test("ne propose pas à une découverte de se réclamer elle-même", async () => {
  const { choixFaits } = await import("../editeur/conditions.js");
  const enquete = { declencheurs: { "examiner:cle":"vue", "examiner:lettre":"lue" } };
  const choix = choixFaits(enquete, "Après", ["preconditions", "examiner:cle"], ["inconnu"]);
  document.body.replaceChildren(choix);
  const cases = [...choix.querySelectorAll("input")];
  expect(cases.map(c => c.value)).toEqual(["lue", "inconnu"]);
  expect(cases[1].checked).toBe(true);
  cases[0].click();
  expect(choix.querySelector("textarea").value).toBe("lue\ninconnu");
});

test("la sortie avant la pause annule la sauvegarde", async () => {
  const envois = await ouvrir();
  vi.stubGlobal("confirm", () => true);
  saisir(document.querySelector("#champ-titre"), "Abandonné");
  choix("tableau").click();
  await attendre();
  expect(envois).toHaveLength(0);
});

test("une écriture en cours termine avant le prochain envoi automatique", async () => {
  const envois = await ouvrir();
  let liberer;
  global.fetch.mockImplementationOnce(async (_url, options) => {
    envois.push(options);
    await new Promise(resolve => { liberer = resolve; });
    return { ok:true, json:async () => ({ enquete:JSON.parse(options.body), revision:"v3" }) };
  });
  const titre = document.querySelector("#champ-titre");
  saisir(titre, "Premier"); await attendre();
  saisir(titre, "Second"); await attendre();
  expect(envois).toHaveLength(1);
  liberer(); await attendre();
  expect(envois).toHaveLength(2);
  expect(envois[1].headers["X-Editor-Revision"]).toBe("v3");
  expect(JSON.parse(envois[1].body).titre).toBe("Second");
});

test("modifier le plan d’une enquête prête exige toujours un enregistrement explicite", async () => {
  const envois = await ouvrir("prete");
  onglet("piece");
  saisir(document.querySelector("#plan-colonnes"), "4");
  choix("plan-taille").click();
  await attendre();
  expect(envois).toHaveLength(0);
  choix("enregistrer").click();
  await attendre();
  expect(JSON.parse(envois[0].body)).toMatchObject({ schemaVersion: 2, statut: "brouillon", plan: { colonnes: 4 } });
});

test("glisse un décor, navigue par flèches et met le nom à jour sans perdre le focus", async () => {
  const envois = await ouvrir();
  onglet("piece");
  saisir(document.querySelector("#plan-colonnes"), "4");
  choix("plan-taille").click();
  const cible = document.querySelector('[data-x="3"][data-y="2"]');
  const transfert = { setData: vi.fn() };
  const geste = (noeud, type) => noeud.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { dataTransfer: transfert }));
  geste(choix("plan-zone"), "dragstart");
  geste(cible, "dragover");
  geste(cible, "drop");
  const nom = document.querySelector("#champ-zones-zone-nom");
  nom.focus();
  saisir(nom, "Comptoir");
  const active = document.querySelector('.plan [aria-pressed="true"]');
  expect(active.textContent).toContain("Comptoir");
  expect(document.activeElement).toBe(nom);
  active.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  expect(document.activeElement.dataset.y).toBe("1");
  await attendre();
  expect(JSON.parse(envois[0].body).zones.zone.nom).toBe("Comptoir");
});
