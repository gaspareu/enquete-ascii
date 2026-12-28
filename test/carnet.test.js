// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { brancherCarnet } from "../public/carnet.js";

const $ = s => document.querySelector(s);
const objetsConnus = [{ id: "m", nom: "Montre" }, { id: "c", nom: "Clé" }];
let etat, vue;
function monter() {
  document.body.innerHTML = readFileSync("public/index.html", "utf8").split("<body>")[1].split("</body>")[0];
  const carnet = $("#carnet");
  carnet.showModal = () => { carnet.open = true; };
  carnet.close = () => { carnet.open = false; };
  brancherCarnet({ apiBase: "/api/exemple", obtenirVue: () => vue, obtenirEtat: () => etat,
    obtenirPistes: () => ["Où étiez-vous ?"] });
  $("#btn-carnet").click();
}
function choisir(a, b) {
  $("#indice-a").value = a;
  $("#indice-b").value = b;
  $("#indice-b").dispatchEvent(new Event("change"));
  $("#lier").click();
}
function noter(texte) {
  $("#notes").value = texte;
  $("#notes").dispatchEvent(new Event("input"));
}
beforeEach(() => {
  localStorage.clear();
  vue = { revision: "a", personnage: { nom: "Julie" }, zones: { N: {nom:"Salon", objetsCaches:["secret"]} } };
  etat = { sac: ["m"], objetsConnus, historique: [
    {role:"joueur", texte:"Je soupçonne M."},
    {role:"systeme", texte:"<img src=x>", contexte:{type:"zone", id:"N"}},
    {role:"personnage", texte:"Je suis sortie."},
  ] };
});
test("ne classe que les paroles du personnage et les objets connus, sans interpréter le HTML", () => {
  monter();
  expect($("#carnet").open).toBe(true);
  expect($("#declarations").textContent).toBe("Je suis sortie.");
  expect($("#chronologie").textContent).toContain("Je soupçonne M.");
  expect($("#chronologie").textContent).toContain("Salon");
  expect($("#chronologie").textContent).toContain("<img src=x>");
  expect($("#carnet img")).toBeNull();
  expect($("#indices").textContent).toContain("Montre");
  expect($("#carnet").textContent).not.toContain("secret");
  expect($("#carnet").textContent).toContain("Où étiez-vous ?");
  $("#fermer-carnet").click();
  expect($("#carnet").open).toBe(false);
  etat = { ...etat, objetsConnus: [] };
  $("#btn-carnet").click();
  expect($("#indices").textContent).not.toContain("Montre");
  expect($("#lier").disabled).toBe(true);
});
test("rapproche deux indices une seule fois, même inversés, et permet leur suppression", () => {
  monter();
  choisir("m", "m");
  expect($("#liens li")).toBeNull();
  choisir("m", "c");
  choisir("c", "m");
  expect(document.querySelectorAll("#liens li")).toHaveLength(1);
  monter();
  expect($("#liens li").textContent).toContain("Clé");
  $("#liens button").click();
  expect($("#liens li")).toBeNull();
  expect(etat.sac).toEqual(["m"]);
});
test("isole les notes selon la révision, sans recopier la conversation, et les oublie au redémarrage", () => {
  monter(); noter("Mon hypothèse");
  expect(JSON.stringify(localStorage)).not.toContain("Je suis sortie.");
  monter(); expect($("#notes").value).toBe("Mon hypothèse");
  vue = { ...vue, revision: "b" }; monter(); expect($("#notes").value).toBe("");
  noter("Une autre hypothèse");
  window.dispatchEvent(new Event("enquete:recommencer"));
  monter(); expect($("#notes").value).toBe("");
});
test("garde les notes en mémoire quand le stockage est indisponible", () => {
  const refus = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error(); });
  try {
    monter(); noter("Une piste");
    $("#fermer-carnet").click(); $("#btn-carnet").click();
    expect($("#notes").value).toBe("Une piste");
    expect($("#etat-notes").textContent).toContain("page");
  } finally { refus.mockRestore(); }
});
test("l’effacement manuel exige une confirmation et préserve le journal", () => {
  const confirmer = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    monter(); noter("Un soupçon"); choisir("m", "c");
    $("#effacer-notes").click();
    expect($("#notes").value).toBe("Un soupçon");
    $("#effacer-notes").click();
    expect($("#notes").value).toBe("");
    expect($("#liens li")).toBeNull();
    expect($("#declarations").textContent).toBe("Je suis sortie.");
  } finally { confirmer.mockRestore(); }
});

test("effacer le carnet couvre les anciennes révisions de cette enquête uniquement", () => {
  monter(); noter("ancienne");
  const autre = JSON.stringify(["carnet-v1","/api/autre","a"]);
  localStorage.setItem(autre, "autre enquête");
  vue = { ...vue, revision:"b" }; monter(); noter("récente");
  window.dispatchEvent(new Event("enquete:recommencer"));
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem(autre)).toBe("autre enquête");
});

test("la partie privée ne reprend ni ne modifie les notes persistantes", () => {
  history.replaceState({}, "", "/?prive=1");
  try {
    const cle = JSON.stringify(["carnet-v1","/api/exemple","a"]);
    localStorage.setItem(cle, JSON.stringify({ texte:"persistante" }));
    monter();
    expect($("#notes").value).toBe("");
    noter("temporaire");
    expect(JSON.parse(localStorage.getItem(cle)).texte).toBe("persistante");
  } finally { history.replaceState({}, "", "/"); }
});
