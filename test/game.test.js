// @vitest-environment jsdom
//
// Tests d'orchestration DOM de public/game.js (T-04). game.js n'exporte rien :
// il lit le DOM, attache ses écouteurs et lance init() AU CHARGEMENT du module.
// On monte donc le DOM et on mocke fetch AVANT l'import, puis on réimporte le
// module à neuf à chaque test (vi.resetModules) pour repartir d'un état vierge.

import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";

// Structure DOM minimale attendue par game.js (calquée sur public/index.html).
const MARKUP = `
  <pre id="visuel"></pre>
  <figure id="portrait-personnage" class="cache">
    <img id="portrait-personnage-image" alt="" />
  </figure>
  <figure id="illustration-zone" class="cache">
    <img id="illustration-zone-image" alt="" />
  </figure>
  <div id="plan"></div>
  <ul id="sac"></ul>
  <button id="btn-accuser" type="button"></button>
  <div id="dialogue" role="log" tabindex="0"></div>
  <button id="btn-nouvelle-reponse" type="button" hidden>Nouvelle réponse</button>
  <form id="saisie">
    <textarea id="message" aria-label="Votre message"></textarea>
    <button id="btn-envoyer" type="submit">Envoyer</button>
    <button id="btn-micro" type="button">🎙</button>
    <button id="btn-voix" type="button" aria-pressed="false">🔊</button>
  </form>
  <ul id="pistes" hidden></ul>
  <div id="modale" class="cache"><div id="modale-contenu"></div></div>
`;

// Vue publique factice : la forme exacte que game.js consomme (cf. vuePublique).
const VUE = {
  intro: "Vous entrez dans le bureau.",
  personnage: { nom: "Victor", visage: "[ O _ O ]" },
  zones: {
    N: {
      nom: "bibliothèque",
      article: "la",
      description: "Une bibliothèque poussiéreuse.",
      illustration: "/images/nord.png",
      objetsCaches: ["livre", "cle"],
    },
    S: { nom: "bureau", article: "le", description: "Un bureau en désordre.", objetsCaches: ["lettre"] },
    SE: {
      nom: "corbeille à papier",
      article: "la",
      aliases: ["corbeille", "poubelle"],
      description: "Une corbeille à papier près du bureau.",
      objetsCaches: ["brochure", "courrier_syndic"],
    },
  },
  debrief: {
    questions: [
      { id: "qui", question: "Qui a tué ?" },
      { id: "mobile", question: "Pourquoi ?" },
    ],
  },
};

const OBJETS_CONNUS = [
  { id: "livre", nom: "Vieux livre", aliases: ["livre"], ramassable: false },
  { id: "cle", nom: "Petite clé", aliases: ["clé"], ramassable: true },
  { id: "lettre", nom: "Lettre froissée", aliases: ["lettre"], ramassable: true },
  { id: "brochure", nom: "Brochure de vente de l'appartement", aliases: ["brochure"], ramassable: false },
  { id: "courrier_syndic", nom: "Courrier du syndic déchiré", aliases: ["courrier"], ramassable: false },
];

const DECISION_LAURENT = {
  type: "dialoguer",
  contexte: { type: "personnage", id: "laurent" },
};

const rep = (data, ok = true) => ({ ok, json: async () => data });

// Construit un ReadableStream qui émet les trames SSE fournies, dans l'ordre.
function fluxSSE(frames) {
  const enc = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < frames.length) controller.enqueue(enc.encode(frames[i++]));
      else controller.close();
    },
  });
}
// Raccourci : des trames `delta` (un fragment chacune) suivies d'une trame `fin`.
const tramesDelta = (...morceaux) => [
  ...morceaux.map((t) => `event: delta\ndata: ${JSON.stringify({ texte: t })}\n\n`),
  "event: fin\ndata: {}\n\n",
];
// Flux piloté manuellement par le test (pour observer le caret en cours de route).
function fluxManuel() {
  let ctrl;
  const stream = new ReadableStream({ start: (c) => (ctrl = c) });
  const enc = new TextEncoder();
  return {
    stream,
    push: (frame) => ctrl.enqueue(enc.encode(frame)),
    fin: () => ctrl.close(),
  };
}

// Routeur fetch par défaut, surchargeable par test via `reponses`.
function monterFetch(reponses = {}) {
  let sequence = 0;
  let sac = [];
  return vi.fn(async (url, opts) => {
    const chemin = reponses.apiPrefix && url.startsWith(`${reponses.apiPrefix}/`)
      ? `/api${url.slice(reponses.apiPrefix.length)}` : url;
    if (chemin === "/api/scenario") {
      if (reponses.scenarioErreur) throw new Error("réseau");
      if (reponses.scenarioRejete) return rep({ erreur: "Enquête indisponible." }, false);
      return rep(reponses.scenario ?? VUE);
    }
    if (chemin === "/api/reprise") return reponses.repriseFn(JSON.parse(opts.body));
    if (chemin === "/api/tour") return reponses.tourFn(JSON.parse(opts.body));
    if (chemin === "/api/interpreter") {
      if (reponses.interpreterErreur) throw new Error("réseau");
      if (reponses.interpreterOk === false) {
        return rep(reponses.interpreter ?? { erreur: "L'interprète est indisponible." }, false);
      }
      const corps = JSON.parse(opts.body);
      if (typeof reponses.interpreterFn === "function") {
        return rep(await reponses.interpreterFn(corps));
      }
      return rep({ decision: reponses.interpreter ?? DECISION_LAURENT });
    }
    if (chemin === "/api/interagir") {
      if (reponses.interagirErreur) throw new Error("réseau");
      const corps = JSON.parse(opts.body);
      if (reponses.interagirOk === false) {
        return rep(reponses.interagir ?? { erreur: "Cette action est impossible." }, false);
      }
      if (typeof reponses.interagirFn === "function") {
        return rep(reponses.interagirFn(corps));
      }
      const { action, cible } = corps.intention;
      if (action === "ramasser" && !sac.includes(cible)) sac = [...sac, cible];
      const narration = action === "fouiller"
        ? "En cherchant dans la corbeille à papier, vous trouvez :\n• Brochure de vente de l'appartement — Un détail à noter.\n• Courrier du syndic déchiré — Un détail à noter."
        : reponses.interagir?.narration ?? `Action : ${action} ${cible}.`;
      return rep({
        narration,
        recus: [`recu-${++sequence}`],
        etatPublic: { sac, objetsConnus: reponses.objetsConnus ?? OBJETS_CONNUS },
      });
    }
    if (chemin === "/api/chat") {
      if (reponses.chatErreur) throw new Error("réseau");
      if (reponses.chatOk === false) return rep(reponses.chat ?? { erreur: "Erreur." }, false);
      if (reponses.chatBody) return { ok: true, body: reponses.chatBody };
      const frames = reponses.chatTrames ?? tramesDelta(reponses.chatTexte ?? "Je n'ai rien à dire.");
      return { ok: true, body: fluxSSE(frames) };
    }
    if (chemin === "/api/debrief") {
      if (reponses.debriefErreur) throw new Error("réseau");
      if (reponses.debriefOk === false) return rep(reponses.debrief ?? { erreur: "Réponses invalides." }, false);
      return rep(
        reponses.debrief ?? {
          total: 12,
          max: 20,
          rang: "Enquêteur compétent",
          details: [{ id: "qui", question: "Qui a tué ?", note: 5, justification: "Exact." }],
        },
      );
    }
    if (chemin === "/api/voix") {
      return { ok: true, blob: async () => new Blob(["audio"]) };
    }
    throw new Error(`URL non mockée : ${url}`);
  });
}

// Monte le DOM, branche le fetch mock, (ré)importe game.js et attend la fin d'init.
async function charger(reponses = {}) {
  document.body.innerHTML = MARKUP;
  // Animations neutralisées par défaut : rendu immédiat, pas d'intervalles qui traînent.
  window.matchMedia = () => ({ matches: true });
  global.fetch = monterFetch(reponses);
  vi.resetModules();
  await import("../public/game.js");
  // init() est asynchrone (fetch + json) : on attend qu'il ait fini de peindre
  // (succès → intro dans le dialogue ; échec → message d'erreur dans le visuel).
  if (reponses.scenarioErreur || reponses.scenarioRejete) {
    await vi.waitFor(() =>
      expect($("visuel").textContent).toBe("Impossible de charger le scénario."),
    );
  } else {
    await vi.waitFor(() => expect($("dialogue").textContent).toContain(VUE.intro));
  }
}

const $ = (id) => document.getElementById(id);
// Cherche un bouton par son libellé (texte) dans un conteneur donné.
const boutonParTexte = (conteneur, texte) =>
  [...conteneur.querySelectorAll("button")].find((b) => b.textContent.includes(texte));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState({}, "", "/");
});

describe("init", () => {
  test("charge l'enquête sélectionnée et dirige dialogue, débrief et voix vers son API", async () => {
    window.history.replaceState({}, "", "/jouer/enquete-test");
    const prefix = "/api/enquetes/enquete-test";
    await charger({
      apiPrefix: prefix,
      scenario: { ...VUE, personnage: { ...VUE.personnage, id: "camille", nom: "Camille" } },
      interpreter: { type: "dialoguer", contexte: { type: "personnage", id: "camille" } },
      chatTrames: tramesDelta("Bonjour."),
    });
    expect(global.fetch.mock.calls[0][0]).toBe(`${prefix}/scenario`);
    $("message").value = "Bonjour";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(global.fetch.mock.calls.some(([url]) => url === `${prefix}/chat`)).toBe(true));
    const appel = global.fetch.mock.calls.find(([url]) => url === `${prefix}/chat`);
    expect(JSON.parse(appel[1].body).contexte.id).toBe("camille");
    $("btn-accuser").click();
    $("form-debrief").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(global.fetch.mock.calls.some(([url]) => url === `${prefix}/debrief`)).toBe(true));
  });
  test("peint le perso, le plan, le sac et l'intro au chargement", async () => {
    await charger();
    expect($("visuel").textContent).toContain("Victor");
    expect($("dialogue").textContent).toContain("Vous entrez dans le bureau.");
    // Le plan a 9 cases (grille 3×3) ; le centre porte le nom du perso.
    const cases = $("plan").querySelectorAll("button.case");
    expect(cases.length).toBe(9);
    expect(boutonParTexte($("plan"), "Victor").disabled).toBe(false);
    expect(boutonParTexte($("plan"), "Victor").classList.contains("active")).toBe(true);
    expect(boutonParTexte($("plan"), "Victor").getAttribute("aria-current")).toBe("location");
    // Sac vide au départ.
    expect($("sac").textContent).toContain("(vide)");
    expect($("message").placeholder).toBe("Décrivez ce que vous observez, faites ou demandez…");
    expect($("dialogue").querySelector(".tour--systeme")).toBeTruthy();
  });

  test("affiche un message d'erreur si le scénario ne se charge pas", async () => {
    await charger({ scenarioErreur: true });
    expect($("visuel").textContent).toBe("Impossible de charger le scénario.");
  });

  test("affiche un message si le brouillon cesse d'être prévisualisable", async () => {
    await charger({ scenarioRejete: true });
    expect($("visuel").textContent).toBe("Impossible de charger le scénario.");
  });

  test("affiche le portrait pixel art quand le personnage en fournit un", async () => {
    await charger({
      scenario: {
        ...VUE,
        personnage: { ...VUE.personnage, portraits: { neutre: "/images/laurent-neutre.png" } },
      },
    });

    expect($("portrait-personnage").classList.contains("cache")).toBe(false);
    expect($("portrait-personnage-image").getAttribute("src")).toBe(
      "/images/laurent-neutre.png",
    );
    expect($("portrait-personnage-image").getAttribute("alt")).toBe("Portrait de Victor");
    expect($("visuel").classList.contains("cache")).toBe(true);
  });
});

// Ouvre la zone "N" du plan.
async function ouvrirZoneNord() {
  const caseN = [...$("plan").querySelectorAll("button.case")].find((b) => b.textContent === "N");
  caseN.click();
}

function envoyerMessage(message) {
  $("message").value = message;
  $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));
}

describe("exploration d'une zone", () => {
  test("affiche l'illustration de la zone sans proposer d'actions", async () => {
    await charger();
    await ouvrirZoneNord();
    expect($("illustration-zone").classList.contains("cache")).toBe(false);
    expect($("illustration-zone-image").getAttribute("src")).toBe("/images/nord.png");
    expect(document.querySelector("#description-zone")).toBeNull();
    expect(document.querySelector("#actions-zone")).toBeNull();
  });

  test("la case centrale du plan revient au face-à-face", async () => {
    await charger();
    await ouvrirZoneNord();
    boutonParTexte($("plan"), "Victor").click();
    expect($("visuel").textContent).toContain("Victor");
    expect(boutonParTexte($("plan"), "Victor").classList.contains("active")).toBe(true);
  });

  test("conserve un placeholder universel quel que soit le contexte observé", async () => {
    await charger();
    await ouvrirZoneNord();
    expect($("message").placeholder).toBe("Décrivez ce que vous observez, faites ou demandez…");
    boutonParTexte($("plan"), "Victor").click();
    expect($("message").placeholder).toBe("Décrivez ce que vous observez, faites ou demandez…");
  });

  test("ramasser un objet dans le chat le met au sac sans appeler le personnage", async () => {
    await charger({
      interagir: { narration: "Vous ramassez : Petite clé." },
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "ramasser",
        cibleId: "cle",
      },
    });
    await ouvrirZoneNord();
    envoyerMessage("Je ramasse la Petite clé.");

    await vi.waitFor(() => expect($("sac").textContent).toContain("Petite clé"));
    expect($("dialogue").textContent).toContain("Vous ramassez : Petite clé.");
    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/interagir");
    expect(JSON.parse(appel[1].body)).toMatchObject({
      contexte: { type: "zone", id: "N" },
      intention: { action: "ramasser", cible: "cle" },
      recus: [],
    });
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
  });

  test("fouille la corbeille à papier dans le chat et y liste les documents trouvés", async () => {
    await charger({
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "SE" },
        action: "fouiller",
        cibleId: "SE",
      },
    });

    envoyerMessage("Qu'est-ce qu'il y a sur le bureau ?");

    await vi.waitFor(() =>
    expect($("dialogue").textContent).toContain("En cherchant dans la corbeille à papier"),
    );
    expect($("dialogue").textContent).toContain("Brochure de vente de l'appartement");
    expect($("dialogue").textContent).toContain("Courrier du syndic déchiré");
    expect(global.fetch.mock.calls.filter(([u]) => u === "/api/interagir")).toHaveLength(1);
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
  });

  test("applique la décision de fouille dans la zone observée", async () => {
    await charger({
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "fouiller",
        cibleId: "N",
      },
    });
    await ouvrirZoneNord();
    envoyerMessage("Qu'est-ce qu'il y a dans cette zone ?");

    await vi.waitFor(() => expect(global.fetch.mock.calls.some(([u]) => u === "/api/interagir")).toBe(true));
    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/interagir");
    expect(JSON.parse(appel[1].body).intention).toEqual({ action: "fouiller", cible: "N" });
  });

  test("un refus d'action reste une narration de scène et ne bascule pas vers Claude", async () => {
    await charger({
      interagirOk: false,
      interagir: { erreur: "Cet objet n'est pas dans la zone." },
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "examiner",
        cibleId: "lettre",
      },
    });
    await ouvrirZoneNord();
    envoyerMessage("J'examine la Lettre froissée.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Cet objet n'est pas dans la zone."));
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
  });

  test("explique qu'une prévisualisation doit redémarrer après modification", async () => {
    await charger({
      interagirOk: false,
      interagir: { erreur: "Reçus invalides." },
      interpreter: { type: "interagir", contexte: { type: "zone", id: "N" }, action: "fouiller", cibleId: "N" },
    });
    await ouvrirZoneNord();
    envoyerMessage("Je fouille la zone.");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Recommencez la partie"));
  });

  test("sérialise les soumissions pour ne pas créer deux reçus frères", async () => {
    let resoudreInteraction;
    const interagirFn = vi.fn(() => new Promise((resoudre) => {
      resoudreInteraction = resoudre;
    }));
    await charger({
      interagirFn,
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "ramasser",
        cibleId: "cle",
      },
    });
    await ouvrirZoneNord();

    envoyerMessage("Je ramasse la Petite clé.");
    await vi.waitFor(() => expect(interagirFn).toHaveBeenCalledOnce());
    envoyerMessage("J'examine le Vieux livre.");
    expect(interagirFn).toHaveBeenCalledOnce();

    resoudreInteraction({
      narration: "Vous ramassez : Petite clé.",
      recus: ["recu-unique"],
      etatPublic: { sac: ["cle"], objetsConnus: OBJETS_CONNUS },
    });
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Vous ramassez : Petite clé."));
  });

  test("une clarification est locale et ne contacte pas Laurent", async () => {
    await charger({
      interpreter: {
        type: "clarifier",
        contexte: { type: "zone", id: "N" },
        question: "Que souhaitez-vous observer ?",
        choix: [],
      },
    });
    await ouvrirZoneNord();
    envoyerMessage("Regardez ça.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Que souhaitez-vous observer ?"));
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/interpreter")).toBe(true);
  });

  test("une observation décidée par l'interprète déplace aussi la case active", async () => {
    await charger({
      interpreter: { type: "observer", contexte: { type: "zone", id: "S" } },
    });

    envoyerMessage("Regardons le bureau.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Vous observez le bureau."));
    const active = boutonParTexte($("plan"), "S");
    expect(active.classList.contains("active")).toBe(true);
    expect(active.getAttribute("aria-current")).toBe("location");
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
  });

  test("signale l'indisponibilité de l'interprète sans essayer une autre route", async () => {
    await charger({
      interpreterOk: false,
      interpreter: { erreur: "Interprète indisponible. Renseignez ANTHROPIC_API_KEY dans .env." },
    });

    envoyerMessage("Qu'y a-t-il sur le bureau ?");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Interprète indisponible."));
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/interagir")).toBe(false);
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
  });
});

describe("examen d'une cible", () => {
  test("affiche le détail dans le journal sans modale redondante et transmet l'angle", async () => {
    await charger({
      interagir: { narration: "Une clé ancienne, gravée d'initiales." },
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "examiner",
        cibleId: "cle",
        angle: "aspect",
      },
    });
    await ouvrirZoneNord();
    envoyerMessage("J'examine la Petite clé.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Une clé ancienne"));
    expect($("modale").classList.contains("cache")).toBe(true);
    const appel = global.fetch.mock.calls.find(([url]) => url === "/api/interagir");
    expect(JSON.parse(appel[1].body)).not.toHaveProperty("question");
    expect(JSON.parse(appel[1].body).angle).toBe("aspect");
  });

  test("permet d'examiner un objet ramassé depuis le chat", async () => {
    const decisions = [
      {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "ramasser",
        cibleId: "cle",
      },
      {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "examiner",
        cibleId: "cle",
      },
    ];
    await charger({
      interagir: { narration: "La clé porte une trace de cire." },
      interpreterFn: () => ({ decision: decisions.shift() }),
    });
    await ouvrirZoneNord();
    envoyerMessage("Je prends la Petite clé.");
    await vi.waitFor(() => expect($("sac").textContent).toContain("Petite clé"));

    envoyerMessage("Je regarde la Petite clé.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("trace de cire"));
  });

  test("signale l'échec réseau d'une interaction sans ouvrir de modale", async () => {
    await charger({
      interagirErreur: true,
      interpreter: {
        type: "interagir",
        contexte: { type: "zone", id: "N" },
        action: "examiner",
        cibleId: "livre",
      },
    });
    await ouvrirZoneNord();
    envoyerMessage("J'inspecte le Vieux livre.");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Impossible d'agir (réseau)."));
    expect($("modale").classList.contains("cache")).toBe(true);
  });
});

describe("dialogue (envoi de message)", () => {
  test("envoie le message, affiche la réponse en flux et exclut la narration de l'historique LLM", async () => {
    await charger({ chatTrames: tramesDelta("Bonjour, ", "que voulez-vous ?") });
    $("message").value = "Salut Victor";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));

    await vi.waitFor(() =>
      expect($("dialogue").textContent).toContain("Bonjour, que voulez-vous ?"),
    );
    expect($("dialogue").textContent).toContain("Vous : Salut Victor");
    expect($("message").value).toBe("");

    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/chat");
    const corps = JSON.parse(appel[1].body);
    expect(corps.message).toBe("Salut Victor");
    expect(corps.historique.some((t) => t.role === "systeme")).toBe(false);
    expect($("dialogue").querySelector(".tour--joueur")?.textContent).toContain("Salut Victor");
    expect($("dialogue").querySelector(".tour--personnage")?.textContent).toContain("Bonjour,");
  });

  test("ajoute les tours terminés sans réannoncer tout le journal", async () => {
    await charger({ chatTrames: tramesDelta("Je vous écoute.") });
    const remplacer = vi.spyOn($("dialogue"), "replaceChildren");

    envoyerMessage("Parlons.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Je vous écoute."));
    expect(remplacer).not.toHaveBeenCalled();
  });

  test("affiche une didascalie SSE séparée de la parole", async () => {
    await charger({
      chatTrames: [
        `event: didascalie\ndata: ${JSON.stringify({ texte: "Laurent joint les mains." })}\n\n`,
        `event: delta\ndata: ${JSON.stringify({ texte: "Je vous écoute." })}\n\n`,
        "event: fin\ndata: {}\n\n",
      ],
    });

    envoyerMessage("Parlons.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Je vous écoute."));
    const tour = $("dialogue").querySelector(".tour--personnage");
    expect(tour?.querySelector("em")?.textContent).toBe("Laurent joint les mains.");
    expect(tour?.textContent).toContain("Victor : Je vous écoute.");
  });

  test("adapte le portrait au ton de la réponse de Laurent", async () => {
    await charger({
      chatTexte: "Cette accusation est injuste. Laissez-moi tranquille.",
      scenario: {
        ...VUE,
        personnage: {
          ...VUE.personnage,
          portraits: {
            neutre: "/images/laurent-neutre.png",
            mefiant: "/images/laurent-mefiant.png",
            irrite: "/images/laurent-irrite.png",
            inquiet: "/images/laurent-inquiet.png",
          },
        },
      },
    });

    envoyerMessage("Vous avez quelque chose à cacher ?");

    await vi.waitFor(() =>
      expect($("portrait-personnage-image").getAttribute("src")).toBe(
        "/images/laurent-irrite.png",
      ),
    );
  });

  test("ne réinterprète pas une ancienne didascalie Markdown comme un geste", async () => {
    await charger({ chatTexte: '*Il fronce les sourcils*\n"Pourquoi tu me dis ça ?"' });

    envoyerMessage("Vous m'évitez ?");

    await vi.waitFor(() =>
      expect($("dialogue").textContent).toContain('Victor : "Pourquoi tu me dis ça ?"'),
    );
    const reaction = $("dialogue").querySelector("em");
    expect(reaction).toBeNull();
    expect($("dialogue").textContent).not.toContain("*Il fronce les sourcils*");
  });

  test("ignore un message vide (pas d'appel au serveur)", async () => {
    await charger();
    $("message").value = "   ";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));
    expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(false);
  });

  test("affiche l'erreur serveur (pré-vol) quand la réponse n'est pas OK", async () => {
    await charger({ chatOk: false, chat: { erreur: "Message trop long." } });
    $("message").value = "Test";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Message trop long."));
  });

  test("ajoute un refus de pré-vol sans recréer le journal accessible", async () => {
    await charger({ chatOk: false, chat: { erreur: "Message trop long." } });
    const remplacer = vi.spyOn($("dialogue"), "replaceChildren");

    envoyerMessage("Test");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Message trop long."));
    expect(remplacer).not.toHaveBeenCalled();
  });

  test("signale une panne réseau", async () => {
    await charger({ chatErreur: true });
    $("message").value = "Test";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() =>
      expect($("dialogue").textContent).toContain("Le personnage est injoignable (réseau)."),
    );
  });

  test("erreur en cours de flux : garde le texte partiel et signale l'interruption", async () => {
    await charger({
      chatTrames: [
        `event: delta\ndata: ${JSON.stringify({ texte: "Je commence" })}\n\n`,
        `event: erreur\ndata: ${JSON.stringify({ erreur: "x" })}\n\n`,
      ],
    });
    $("message").value = "Test";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Je commence"));
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("interrompue"));
  });

  test("conserve le journal global mais n'envoie à Laurent que son propre canal", async () => {
    const decisions = [
      { type: "interagir", contexte: { type: "zone", id: "N" }, action: "examiner", cibleId: "livre" },
      DECISION_LAURENT,
      { type: "observer", contexte: { type: "zone", id: "S" } },
      DECISION_LAURENT,
    ];
    await charger({
      interagir: { narration: "Vous examinez le livre." },
      interpreterFn: () => ({ decision: decisions.shift() }),
    });
    await ouvrirZoneNord();
    envoyerMessage("J'examine le Vieux livre.");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Vous examinez le livre."));

    boutonParTexte($("plan"), "Victor").click();
    envoyerMessage("Bonjour Victor.");
    await vi.waitFor(() => expect(global.fetch.mock.calls.filter(([u]) => u === "/api/chat")).toHaveLength(1));
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Je n'ai rien à dire."));

    boutonParTexte($("plan"), "S").click();
    envoyerMessage("Que vois-je ici ?");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Vous observez le bureau."));
    await vi.waitFor(() => expect($("message").disabled).toBe(false));

    boutonParTexte($("plan"), "Victor").click();
    envoyerMessage("Vous vous souvenez de moi ?");
    await vi.waitFor(() => expect(global.fetch.mock.calls.filter(([u]) => u === "/api/chat")).toHaveLength(2));

    const appels = global.fetch.mock.calls.filter(([u]) => u === "/api/chat");
    const second = JSON.parse(appels[1][1].body);
    expect(second.historique.map((tour) => tour.texte)).toEqual([
      "Bonjour Victor.",
      "Je n'ai rien à dire.",
    ]);
    expect($("dialogue").textContent).toContain("Vous examinez le livre.");
    expect($("dialogue").textContent).toContain("Vous observez le bureau.");
  });

  test("absorbe la trame progression avant de réutiliser les reçus", async () => {
    await charger({
      interpreterFn: () => ({
        decision: global.fetch.mock.calls.some(([url]) => url === "/api/chat")
          ? { type: "interagir", contexte: { type: "zone", id: "N" }, action: "examiner", cibleId: "livre" }
          : DECISION_LAURENT,
      }),
      chatTrames: [
        `event: delta\ndata: ${JSON.stringify({ texte: "D'accord." })}\n\n`,
        `event: progression\ndata: ${JSON.stringify({ recus: ["recu-laurent"] })}\n\n`,
        "event: fin\ndata: {}\n\n",
      ],
    });
    envoyerMessage("Bonjour Victor.");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("D'accord."));

    await ouvrirZoneNord();
    envoyerMessage("J'examine le Vieux livre.");
    await vi.waitFor(() => expect(global.fetch.mock.calls.some(([u]) => u === "/api/interagir")).toBe(true));
    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/interagir");
    expect(JSON.parse(appel[1].body).recus).toEqual(["recu-laurent"]);
  });

  test("propose une piste face à Laurent et la place dans la saisie sans l'envoyer", async () => {
    await charger({
      chatTrames: [
        `event: progression\ndata: ${JSON.stringify({
          recus: [],
          pistes: ["Qui a partagé la tisane ?"],
        })}\n\n`,
        "event: fin\ndata: {}\n\n",
      ],
    });
    envoyerMessage("Parlons.");

    await vi.waitFor(() => expect($("pistes").hidden).toBe(false));
    boutonParTexte($("pistes"), "Qui a partagé").click();
    expect($("message").value).toBe("Qui a partagé la tisane ?");
    expect(global.fetch.mock.calls.filter(([u]) => u === "/api/chat")).toHaveLength(1);
  });
});

describe("donner un objet", () => {
  test("la remise passe par l'interaction signée, sans note libre au chat", async () => {
    const decisions = [
      { type: "interagir", contexte: { type: "zone", id: "N" }, action: "ramasser", cibleId: "cle" },
      { type: "interagir", contexte: { type: "personnage", id: "laurent" }, action: "donner", cibleId: "cle" },
      DECISION_LAURENT,
    ];
    await charger({
      interagir: { narration: "Vous tendez Petite clé à Victor." },
      interpreterFn: () => ({ decision: decisions.shift() }),
    });
    await ouvrirZoneNord();
    envoyerMessage("Je ramasse la Petite clé.");
    await vi.waitFor(() => expect($("sac").textContent).toContain("Petite clé"));
    boutonParTexte($("plan"), "Victor").click();
    envoyerMessage("Je donne la Petite clé à Victor.");

    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Vous tendez Petite clé à Victor."));
    await vi.waitFor(() => expect($("message").disabled).toBe(false));
    envoyerMessage("Tenez.");
    await vi.waitFor(() => expect(global.fetch.mock.calls.some(([u]) => u === "/api/chat")).toBe(true));
    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/chat");
    const corps = JSON.parse(appel[1].body);
    expect(Object.keys(corps).sort()).toEqual(["contexte", "historique", "message", "recus"]);
  });
});

describe("débrief", () => {
  test("ouvre un formulaire avec un champ par question", async () => {
    await charger();
    $("btn-accuser").click();
    await vi.waitFor(() => expect($("modale").classList.contains("cache")).toBe(false));
    const champs = $("modale-contenu").querySelectorAll("textarea");
    expect(champs.length).toBe(2);
    expect($("modale-contenu").textContent).toContain("Qui a tué ?");
    expect($("modale-contenu").textContent).toContain("Pourquoi ?");
  });

  test("rend le verdict et affiche le score + rang", async () => {
    await charger();
    $("btn-accuser").click();
    await vi.waitFor(() => expect($("modale-contenu").querySelectorAll("textarea").length).toBe(2));
    const champs = $("modale-contenu").querySelectorAll("textarea");
    champs[0].value = "Laurent.";
    champs[1].value = "Jalousie.";
    $("form-debrief").dispatchEvent(new Event("submit", { cancelable: true }));

    await vi.waitFor(() => expect($("modale-contenu").textContent).toContain("Enquêteur compétent"));
    expect($("modale-contenu").textContent).toContain("12 / 20");
    expect(boutonParTexte($("modale-contenu"), "Rejouer")).toBeTruthy();

    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/debrief");
    const corps = JSON.parse(appel[1].body);
    expect(corps.reponses).toEqual([
      { id: "qui", reponse: "Laurent." },
      { id: "mobile", reponse: "Jalousie." },
    ]);
  });

  test("« Annuler » referme le formulaire", async () => {
    await charger();
    $("btn-accuser").click();
    await vi.waitFor(() => expect($("modale").classList.contains("cache")).toBe(false));
    boutonParTexte($("modale-contenu"), "Annuler").click();
    expect($("modale").classList.contains("cache")).toBe(true);
  });

  test("signale une panne réseau au débrief", async () => {
    await charger({ debriefErreur: true });
    $("btn-accuser").click();
    await vi.waitFor(() => expect($("modale-contenu").querySelectorAll("textarea").length).toBe(2));
    const champ = $("modale-contenu").querySelector("textarea");
    champ.value = "Laurent.";
    $("form-debrief").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() =>
      expect($("modale-contenu").textContent).toContain("Impossible de soumettre le débrief"),
    );
    expect(champ.value).toBe("Laurent.");
    expect(boutonParTexte($("modale-contenu"), "Rendre mon verdict").disabled).toBe(false);
  });
});

describe("flux de la réponse", () => {
  test("affiche un caret pendant le flux, retiré à la fin", async () => {
    const flux = fluxManuel();
    await charger({ chatBody: flux.stream });

    $("message").value = "Salut";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));

    flux.push(`event: delta\ndata: ${JSON.stringify({ texte: "Bonjour" })}\n\n`);
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("▌"));

    flux.push("event: fin\ndata: {}\n\n");
    flux.fin();
    await vi.waitFor(() => {
      expect($("dialogue").textContent).not.toContain("▌");
      expect($("dialogue").textContent).toContain("Bonjour");
    });
  });
});

describe("mode vocal (T-07)", () => {
  test("le bouton Voix bascule l'état aria-pressed", async () => {
    await charger();
    const btn = $("btn-voix");
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    btn.click();
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    btn.click();
    expect(btn.getAttribute("aria-pressed")).toBe("false");
  });

  test("voix active : la réplique déclenche un appel à /api/voix", async () => {
    // Stubs audio (jsdom n'implémente pas play()).
    global.URL.createObjectURL = () => "blob:x";
    global.URL.revokeObjectURL = () => {};
    window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

    await charger({ chatTrames: tramesDelta("Bonjour.") });
    $("btn-voix").click(); // active la voix

    $("message").value = "Salut";
    $("saisie").dispatchEvent(new Event("submit", { cancelable: true }));

    await vi.waitFor(() =>
      expect(global.fetch.mock.calls.some(([u]) => u === "/api/voix")).toBe(true),
    );
    const appel = global.fetch.mock.calls.find(([u]) => u === "/api/voix");
    expect(JSON.parse(appel[1].body).texte).toContain("Bonjour.");
  });

  test("micro indisponible : le bouton Parler est masqué", async () => {
    await charger(); // pas de SpeechRecognition sur window
    expect($("btn-micro").hidden).toBe(true);
  });

  test("micro disponible : un clic remplit le champ avec la transcription", async () => {
    let reco;
    class FauxReco {
      constructor() {
        this.ecouteurs = {};
        this.start = () => {};
        this.stop = () => {};
        reco = this;
      }
      addEventListener(type, cb) {
        this.ecouteurs[type] = cb;
      }
    }
    window.SpeechRecognition = FauxReco;

    await charger();
    $("btn-micro").click();
    reco.ecouteurs.result({ results: [[{ transcript: "où étais-tu hier soir" }]] });
    expect($("message").value).toBe("où étais-tu hier soir");

    delete window.SpeechRecognition;
  });
});


describe("absence d’une cible dans la zone courante", () => {
  test("affiche la narration serveur et conserve la zone courante", async () => {
    await charger({ interpreter: { type: "observer", contexte: { type: "zone", id: "N" }, narration: "Vous ne voyez pas de table dans cette zone. Une bibliothèque poussiéreuse." } });
    await ouvrirZoneNord();
    envoyerMessage("Examiner la table");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Vous ne voyez pas de table dans cette zone."));
    expect(global.fetch.mock.calls.some(([url]) => url === "/api/interagir")).toBe(false);
    expect(global.fetch.mock.calls.some(([url]) => url === "/api/chat")).toBe(false);
  });
});


describe("lisibilité des observations", () => {
  test("identifie une observation sans l’attribuer au personnage et conserve ses paragraphes", async () => {
    await charger({ interpreter: { type: "interagir", contexte: { type: "zone", id: "N" }, action: "examiner", cibleId: "livre" }, interagir: { narration: "La couverture est usée.\n\nUne marque traverse le dos." } });
    await ouvrirZoneNord();
    envoyerMessage("Examiner le livre");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Une marque traverse le dos."));
    const tour = [...$("dialogue").querySelectorAll(".tour--systeme")].find((tour) => tour.textContent.includes("La couverture"));
    expect(tour.querySelector(".tour-repere")?.textContent).toBe("Observation");
    expect(tour.querySelector(".tour-texte").textContent).toBe("La couverture est usée.\n\nUne marque traverse le dos.");
    expect(tour.querySelector(".tour-auteur")).toBeNull();
  });
  test("sépare l’attente temporaire de la prose de scène", async () => {
    let terminer;
    await charger({ interpreterFn: () => new Promise((resolve) => { terminer = resolve; }) });
    envoyerMessage("Bonjour");
    await vi.waitFor(() => expect($("dialogue").querySelector(".tour--attente")).toBeTruthy());
    expect($("dialogue").querySelector(".tour--attente .tour-repere")).toBeNull();
    expect($("dialogue").querySelector(".tour--attente .tour-auteur")).toBeNull();
    terminer({ decision: { type: "observer", contexte: { type: "zone", id: "N" } } });
    await vi.waitFor(() => expect($("dialogue").querySelector(".tour--attente")).toBeNull());
  });
  test("présente une panne comme Information plutôt que comme une observation", async () => {
    await charger({ interpreterErreur: true });
    envoyerMessage("Examiner le livre");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("indisponible"));
    expect($("dialogue").lastElementChild.querySelector(".tour-repere")?.textContent).toBe("Information");
  });
});


describe("envoi multiligne", () => {
  test("Entrée transmet les paragraphes et désactive Envoyer pendant la réponse", async () => {
    const flux = fluxManuel();
    await charger({ chatBody: flux.stream });
    $("message").focus();
    $("message").value = "Où étiez-vous ?\nQue faisiez-vous ?";
    $("message").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect($("btn-envoyer").disabled).toBe(true));
    await vi.waitFor(() => expect(global.fetch.mock.calls.some(([url]) => url === "/api/chat")).toBe(true));
    const appel = global.fetch.mock.calls.find(([url]) => url === "/api/chat");
    expect(JSON.parse(appel[1].body).message).toBe("Où étiez-vous ?\nQue faisiez-vous ?");
    // Comme le navigateur réel, la désactivation retire le focus de la saisie.
    $("message").blur();
    flux.push('event: delta\ndata: {"texte":"Chez moi."}\n\n');
    flux.push("event: fin\ndata: {}\n\n");
    flux.fin();
    await vi.waitFor(() => expect($("btn-envoyer").disabled).toBe(false));
    expect(document.activeElement).toBe($("message"));
  });
});

describe("fluidité du chat et clarification", () => {
  test("affiche le message avant la résolution de l'interprète sans doublon", async () => {
    let terminer;
    await charger({ interpreterFn: () => new Promise((resolve) => { terminer = resolve; }) });
    envoyerMessage("Identifier les traces");
    expect($("dialogue").querySelectorAll(".tour--joueur")).toHaveLength(1);
    expect($("dialogue").textContent).toContain("Identifier les traces");
    terminer({ decision: { type: "clarifier", choix: [], question: "Quelle cible ?" } });
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Quelle cible ?"));
    expect($("dialogue").querySelectorAll(".tour--joueur")).toHaveLength(1);
  });
  test("annonce le changement de zone une seule fois", async () => {
    await charger();
    boutonParTexte($("plan"), "N").click();
    expect($("dialogue").textContent).toContain("Vous observez la bibliothèque.");
    boutonParTexte($("plan"), "N").click();
    expect([...$("dialogue").querySelectorAll(".tour--systeme")].filter((tour) => tour.textContent.includes("Vous observez la bibliothèque."))).toHaveLength(1);
  });
  test("transmet le journal précédent après une précision", async () => {
    await charger({ interpreterFn: ({ historique }) => ({ decision: historique.some((tour) => tour.texte === "Identifier les traces de doigts ?")
      ? { type: "interagir", contexte: { type: "zone", id: "S" }, action: "examiner", cibleId: "telephone", angle: "identite" }
      : { type: "clarifier", choix: [{ type: "objet", id: "telephone", libelle: "Téléphone d’Hélène" }], question: "Parlez-vous du téléphone ?" } }) });
    envoyerMessage("Identifier les traces de doigts ?");
    await vi.waitFor(() => expect($("btn-envoyer").disabled).toBe(false));
    envoyerMessage("du téléphone");
    await vi.waitFor(() => expect($("dialogue").textContent).toContain("Action : examiner telephone"));
    const appels = global.fetch.mock.calls.filter(([url]) => url === "/api/interpreter");
    expect(JSON.parse(appels[1][1].body).historique).toContainEqual({ role: "joueur", texte: "Identifier les traces de doigts ?" });
    expect(JSON.parse(appels[1][1].body).historique).toContainEqual({ role: "systeme", texte: "Parlez-vous du téléphone ?" });
    expect(JSON.parse(appels[1][1].body).historique.some((tour) => tour.texte === "du téléphone")).toBe(false);
    expect($("dialogue").querySelectorAll(".tour--joueur")).toHaveLength(2);
  });
});

describe("chat orchestré par scène", () => {
  const scenes = { ...VUE, orchestration: "scenes" };
  const frames = (...events) => fluxSSE(events.map(([event,data])=>`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  test("un message passe par /tour, reste immédiat et mémorise la réponse signée",async()=>{
    let finir;
    await charger({scenario:scenes,tourFn:()=>new Promise(r=>{finir=r;})});
    envoyerMessage("Quel détail ?");
    expect($("dialogue").textContent).toContain("Quel détail ?");
    finir({ok:true,body:frames(["precision",{texte:"De quel objet ?"}],["memoire",{token:"memoire-1"}],["fin",{}])});
    await vi.waitFor(()=>expect($("message").disabled).toBe(false));
    expect($("dialogue").textContent).toContain("De quel objet ?");
    envoyerMessage("Le livre");
    const appels=global.fetch.mock.calls.filter(([u])=>u==="/api/tour");
    expect(JSON.parse(appels[1][1].body).memoireConversation).toBe("memoire-1");
    expect(global.fetch.mock.calls.some(([u])=>["/api/chat","/api/interpreter","/api/interagir"].includes(u))).toBe(false);
    finir({ok:true,body:frames(["fin",{}])});
    await vi.waitFor(()=>expect($("message").disabled).toBe(false));
  });
  test("le plan navigue par le serveur et n'annonce la zone qu'une fois",async()=>{
    await charger({scenario:scenes,tourFn:async()=>({ok:true,body:frames(["contexte",{contexte:{type:"zone",id:"N"},role:"exploration"}],["observation",{texte:"Vous observez la bibliothèque."}],["fin",{}])})});
    boutonParTexte($("plan"),"N").click();
    await vi.waitFor(()=>expect($("message").disabled).toBe(false));
    const appel=global.fetch.mock.calls.find(([u])=>u==="/api/tour");
    expect(JSON.parse(appel[1].body).navigation).toEqual({type:"zone",id:"N"});
    expect([...$("dialogue").querySelectorAll(".tour--systeme")].filter(t=>t.textContent.includes("Vous observez la bibliothèque."))).toHaveLength(1);
    expect(boutonParTexte($("plan"),"N").getAttribute("aria-current")).toBe("location");
  });
  test("une erreur après progression conserve reçu et mémoire pour le tour suivant",async()=>{
    await charger({scenario:scenes,tourFn:async()=>({ok:true,body:frames(["progression",{recus:["nouveau"]}],["erreur",{erreur:"Suite interrompue"}],["memoire",{token:"memoire-2"}],["fin",{}])})});
    envoyerMessage("Action");await vi.waitFor(()=>expect($("message").disabled).toBe(false));
    envoyerMessage("Reprendre");await vi.waitFor(()=>expect($("message").disabled).toBe(false));
    const appels=global.fetch.mock.calls.filter(([u])=>u==="/api/tour");
    expect(JSON.parse(appels[1][1].body)).toMatchObject({recus:["nouveau"],memoireConversation:"memoire-2"});
  });
  test("une trame de progression suffit à reprendre si le réseau coupe avant la mémoire finale", async () => {
    let tours = 0;
    await charger({ scenario: scenes, tourFn: async () => {
      if (++tours !== 1) return { ok: true, body: frames(["fin", {}]) };
      let lu = false;
      return { ok: true, body: { getReader: () => ({
        read: async () => {
          if (lu) throw new Error("réseau coupé");
          lu = true;
          return { done: false, value: new TextEncoder().encode('event: progression\ndata: {"recus":["confirme"],"memoireConversation":"memoire-confirmee"}\n\n') };
        }, releaseLock: () => {},
      }) } };
    } });
    envoyerMessage("Action");
    await vi.waitFor(() => expect($("message").disabled).toBe(false));
    envoyerMessage("Reprendre");
    await vi.waitFor(() => expect($("message").disabled).toBe(false));
    const appels = global.fetch.mock.calls.filter(([u]) => u === "/api/tour");
    expect(JSON.parse(appels[1][1].body)).toMatchObject({ recus: ["confirme"], memoireConversation: "memoire-confirmee" });
  });

});

test("reprend immédiatement après une progression sans fin de flux, avec inventaire revalidé", async () => {
  localStorage.clear();
  const scenario = { ...VUE, orchestration:"scenes", revision:"v1" };
  const contexte = {type:"zone",id:"N"};
  const flux = fluxManuel();
  await charger({ scenario, tourFn: () => ({ ok:true, body:flux.stream }) });
  envoyerMessage("Je ramasse la clé");
  flux.push('event: contexte\ndata: '+JSON.stringify({contexte})+'\n\n');
  flux.push('event: progression\ndata: '+JSON.stringify({recus:["r"], memoireConversation:"m", etatPublic:{sac:["faux"]}})+'\n\n');
  await vi.waitFor(() => expect(localStorage.length).toBe(1));
  flux.fin();
  await vi.waitFor(() => expect($("message").disabled).toBe(false));
  const repriseFn = vi.fn(() => rep({etatPublic:{sac:["cle"], objetsConnus:OBJETS_CONNUS}, pistes:[]}));
  await charger({ scenario, repriseFn });
  expect(repriseFn).toHaveBeenCalledWith({contexte,recus:["r"],memoireConversation:"m"});
  expect($("sac").textContent).toContain("Petite clé");
  expect($("dialogue").textContent).toContain("Je ramasse la clé");
  expect($("plan").querySelector(".active").textContent).toBe("N");
  await charger({ scenario:{ ...scenario, revision:"v2" }, repriseFn });
  expect(repriseFn).toHaveBeenCalledTimes(1);
  expect($("dialogue").textContent).not.toContain("Je ramasse la clé");
  localStorage.clear();
});

test("ne remplace pas une partie si le contrôle serveur est indisponible", async () => {
  const scenario = { ...VUE, orchestration:"scenes", revision:"v1" };
  const cle = "enquete:v1:/api";
  const brut = JSON.stringify({ revision:"v1", recus:[], historique:[], memoireConversation:"m", contexte:{type:"zone",id:"N"} });
  localStorage.setItem(cle, brut);
  document.body.innerHTML = MARKUP;
  global.fetch = monterFetch({ scenario, repriseFn: () => { throw new Error("réseau"); } });
  vi.resetModules();
  await import("../public/game.js");
  await vi.waitFor(() => expect($("modale-contenu").textContent).toContain("Réessayer"));
  expect($("message").disabled).toBe(true);
  expect(localStorage.getItem(cle)).toBe(brut);
  localStorage.clear();
});

test("stockage désactivé : la partie reste jouable et l’utilisateur est averti", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("désactivé"); });
  await charger({ scenario:{ ...VUE, orchestration:"scenes", revision:"v1" } });
  expect($("dialogue").textContent).toContain("Sauvegarde locale indisponible");
  expect($("message").disabled).toBe(false);
  boutonParTexte(document, "Recommencer").click();
  boutonParTexte($("modale-contenu"), "Annuler").click();
  expect($("modale").classList.contains("cache")).toBe(true);
});

test("si l’effacement échoue, la modale reste ouverte et propose de réessayer", async () => {
  localStorage.clear();
  await charger({ scenario:{ ...VUE, orchestration:"scenes", revision:"v1" } });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("refus"); });
  boutonParTexte(document, "Recommencer").click();
  boutonParTexte($("modale-contenu"), "Effacer et recommencer").click();
  expect($("modale-contenu").textContent).toContain("Réessayer");
});

test("la partie sans sauvegarde ignore le journal existant et ne persiste pas les tours", async () => {
  const cle = "enquete:v1:/api";
  const brut = JSON.stringify({ revision:"v1", recus:[], historique:[], memoireConversation:"m", contexte:{type:"zone",id:"N"} });
  localStorage.setItem(cle, brut);
  history.replaceState({}, "", "/?prive=1");
  try {
    const repriseFn = vi.fn();
    const scenario = { ...VUE, orchestration:"scenes", revision:"v1" };
    const flux = fluxManuel();
    await charger({ scenario, repriseFn, tourFn: () => ({ ok:true, body:flux.stream }) });
    expect(repriseFn).not.toHaveBeenCalled();
    envoyerMessage("Une question");
    flux.push('event: memoire\ndata: {"token":"autre"}\n\n');
    flux.fin();
    await vi.waitFor(() => expect($("message").disabled).toBe(false));
    expect(localStorage.getItem(cle)).toBe(brut);
  } finally { history.replaceState({}, "", "/"); localStorage.clear(); }
});
