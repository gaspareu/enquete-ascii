// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import html from "../public/index.html?raw";

const nom = "Le très long couloir <img src=x> des archives municipales";
const personnage = { type: "personnage", reference: "camille", x: 3, y: 5 };
const vue = {
  orchestration: "scenes", revision: "v1", intro: "Enquête au musée",
  personnage: { id: "camille", nom: "Camille", visage: "O" },
  zones: { camille: { nom, description: "Une porte" }, N: { nom: "Parvis" } },
  plan: { colonnes: 4, lignes: 6, placements: [
    personnage, { type: "zone", reference: "camille", x: 2, y: 1 },
    { type: "zone", reference: "N", x: 1, y: 1 },
  ] },
};

async function jouer(scenario = vue) {
  vi.resetModules();
  document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("fetch", vi.fn(async (url, opts) => {
    if (url === "/api/scenario") return Response.json(scenario);
    if (url === "/api/reprise") return Response.json({ etatPublic: { sac: [], objetsConnus: [] }, pistes: [] });
    const contexte = JSON.parse(opts.body).navigation;
    return new Response('event: contexte\ndata: ' + JSON.stringify({ contexte }) +
      '\n\nevent: memoire\ndata: {"token":"m"}\n\nevent: fin\ndata: {}\n\n');
  }));
  await import("../public/game.js");
  await vi.waitFor(() => expect(document.querySelector("#plan button")).toBeTruthy());
  return document.querySelector("#plan");
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("respecte les marges libres et l’ordre de tabulation, affiche le texte intégral", async () => {
  const plan = await jouer();
  expect(plan.style.getPropertyValue("--colonnes")).toBe("4");
  expect(plan.style.getPropertyValue("--lignes")).toBe("6");
  expect([...plan.children].map(b => [b.style.gridColumn, b.style.gridRow, b.textContent, b.tabIndex]))
    .toEqual([["2", "2", "Parvis", 0], ["3", "2", nom, 0], ["4", "6", "Camille", 0]]);
  expect(plan.querySelector("img")).toBeNull();
  expect(plan.children[1].getAttribute("aria-label")).toContain(nom);
  expect(plan.querySelector('[aria-current="location"]').textContent).toBe("Camille");
});

test("navigue et reprend sur la zone homonyme, garde focus et défilement au rendu", async () => {
  const plan = await jouer();
  const zone = plan.children[1];
  zone.focus();
  plan.scrollLeft = 34;
  plan.scrollTop = 67;
  zone.click();
  const contexte = { type: "zone", id: "camille" };
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).navigation).toEqual(contexte);
  await vi.waitFor(() => expect(document.querySelector("#message").disabled).toBe(false));
  expect(plan.querySelectorAll(".active")).toHaveLength(1);
  expect(plan.querySelector(".active")).toBe(zone);
  expect(document.activeElement).toBe(zone);
  expect([plan.scrollLeft, plan.scrollTop]).toEqual([34, 67]);
  const reprise = await jouer();
  expect(fetch.mock.calls.at(-1)[0]).toBe("/api/reprise");
  expect(reprise.querySelector(".active").textContent).toBe(nom);
  reprise.lastElementChild.click();
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).navigation).toEqual({ type: "personnage", id: "camille" });
  await vi.waitFor(() => expect(reprise.querySelector(".active").textContent).toBe("Camille"));
});

test("un personnage seul occupe un plan minimal", async () => {
  const plan = await jouer({ ...vue, zones: {}, plan: { colonnes: 1, lignes: 1, placements: [{ ...personnage, x: 0, y: 0 }] } });
  expect(plan.children).toHaveLength(1);
  expect(plan.firstElementChild.textContent).toBe("Camille");
});

test("fait défiler seulement le plan pour montrer une destination initiale hors champ", async () => {
  const mesures = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
    if (this.id === "plan") return new DOMRect(10, 30, 320, 200);
    if (this.matches("#plan .active")) return new DOMRect(700, 500, 70, 50);
    return new DOMRect();
  });
  try {
    const plan = await jouer({ ...vue, plan: { colonnes: 10, lignes: 10,
      placements: [{ ...personnage, x: 9, y: 9 }] } });
    expect([plan.scrollLeft, plan.scrollTop]).toEqual([440, 320]);
  } finally {
    mesures.mockRestore();
  }
});
