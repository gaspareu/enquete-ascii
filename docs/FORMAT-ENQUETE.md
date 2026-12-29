# Format d'une enquête et graphe de progression

Ce document décrit le format versionné des enquêtes. L'affaire « Ce que
préparait Hélène » sert d'exemple dans
[`data/enquetes/helene/scenario.json`](../data/enquetes/helene/scenario.json).
Son contenu narratif est identique à l'ancien `data/scenario.js`, conservé
pour les anciennes routes. L'[atelier local](../editeur/index.html) permet de
créer et tester de nouvelles enquêtes sans modifier ce module.

> **Attention, spoilers :** les exemples ci-dessous nomment les indices et les
> révélations de l'enquête actuelle. Ce document est destiné aux auteurs, pas
> aux joueurs.

## 1. Modèle mental : un graphe d'acquis, pas un arbre de scènes

Une **zone** situe une action. Un **objet** peut être découvert, examiné,
ramassé ou donné. Une interaction acceptée produit un **événement** signé par le
serveur. Un **déclencheur** associe certains événements à des **flags** (faits
acquis). Des **préconditions** relient ces flags entre eux. Les flags déterminent
les révélations conditionnelles, les connaissances accessibles au personnage et les
pistes d'interrogatoire.

Pour trois acquis indépendants A, B et C, les états sont des *ensembles* :

```mermaid
flowchart TD
    I[Init : aucun acquis] --> A[A]
    I --> B[B]
    I --> C[C]
    A --> AB[A + B]
    B --> AB
    A --> AC[A + C]
    C --> AC
    B --> BC[B + C]
    C --> BC
    AB --> ABC[A + B + C]
    AC --> ABC
    BC --> ABC
```

Les deux chemins `Init → A → A+B` et `Init → B → A+B` atteignent le même
**ensemble de faits** : `A+B = B+A`. De même, `A+C = C+A`. Les flèches du
schéma représentent l'ajout d'un acquis, **pas** des dépendances réciproques
`A exige B` et `B exige A`. Pour représenter une vraie dépendance, on écrit
`B requiert A` ; pour une convergence, `D requiert [A, B]` signifie **ET**.

Cette commutativité vaut pour les flags indépendants et pour la fermeture des
préconditions de `deriverEtat`. Elle n'efface pas la chronologie de la partie :

- `donner` exige que l'objet ait déjà été `ramasser` ; l'ordre est strict ;
- une action verrouillée par `conditionsActions` est refusée tant que ses
  événements requis n'existent pas, et doit être retentée plus tard ;
- un objet examiné trop tôt affiche son `apercu` ou un message neutre si
  ce champ est absent ou vide. Après acquisition
  de la précondition, le joueur doit le **réexaminer** pour voir la révélation
  et pour qu'elle entre dans le contexte du personnage.

Il faut donc distinguer **l'état logique** calculé à partir des actions déjà
faites, **les faits réellement montrés** et **les paroles déjà échangées**.

## 2. Structure des données

Une enquête est un JSON privé sous `data/enquetes/<id>/scenario.json`. Les
identifiants sont des chaînes stables, sans traduction ; les libellés et les
textes affichés sont distincts. `server/enquetes-schema.js` valide les champs
et leurs références avant l'activation ; un brouillon incomplet peut être
enregistré. Les types ci-dessous décrivent le contrat d'auteur du schéma 1.

```ts
type Id = string;
type Flag = string;
type Direction = "N" | "NE" | "E" | "SE" | "S" | "SO" | "O" | "NO";
type AngleObservation = "aspect" | "date" | "cause" | "identite" | "autre";
type CleAction = `${"examiner" | "ramasser" | "donner"}:${Id}`;

type Scenario = {
  schemaVersion: 1;
  id: Id;
  statut: "brouillon" | "prete";
  titre: string;
  intro: string;
  personnage: Personnage;
  zones: Record<Direction, Zone>;
  objets: Record<Id, Objet>;
  connaissances: Connaissance[];
  declencheurs: Partial<Record<CleAction, Flag>>;
  preconditions?: Partial<Record<CleAction, Flag[]>>;
  conditionsActions?: Record<string, { requiertTous: string[] }>;
  pistesInterrogatoire?: Piste[];
  solution: { coupable: boolean; preuvesRequises: Flag[] };
  debrief: Debrief;
};

type Personnage = {
  id?: string;                 // absent seulement dans l'exemple historique Hélène ; requis pour une nouvelle enquête
  nom: string;
  visage: string;              // dessin ASCII de secours
  portraits: Record<"neutre" | "mefiant" | "irrite" | "inquiet", string>;
  personnalite: string;        // prompt privé du personnage
  faitsDeBase: string[];       // toujours présents dans son prompt
};

type Zone = {
  nom: string;
  article: string;             // ex. "la" pour « la bibliothèque »
  aliases: string[];           // noms reconnus par l'interprète
  description: string;
  illustration: string;        // chemin public, ex. /images/nord.jpeg
  objetsCaches: Id[];          // absentes de GET /api/enquetes/:id/scenario
};

type Objet = {
  nom: string;
  aliases?: string[];
  apercu?: string;             // texte non révélateur si précondition manquante
  description: string;         // texte de l’examen révélé
  observations?: Record<Id, string>; // au moins deux détails d’ambiance anodins
  limites?: Partial<Record<AngleObservation, string>>; // réponse prudente approuvée
  ramassable: boolean;
};

type Connaissance = {
  id: Id;
  texte: string;              // consigne/fait injecté dans le prompt
  requiert: Flag[];            // tous les flags sont requis ; [] = immédiat
  evenementQuandExprime?: string;
};

type Piste = {
  question: string;
  requiert: Flag[];            // au moins un flag, puis relation ET
  retireSi?: Flag[];           // relation OU pour retirer la question
};

type Debrief = {
  questions: {
    id: Id;
    question: string;
    bareme: { note: number; critere: string }[];
  }[];
  rangs: { seuil: number; titre: string }[];
};
```

### Schéma 2 du plan et API du jeu

Le schéma 1 décrit la grille classique 3 × 3. Le schéma 2
introduit un plan explicite. Une extension facultative du schéma 1 aurait permis
à un lecteur ancien de reconstruire les huit directions et de perdre des
placements à la sauvegarde. Les champs racine `plan` et `personnages` sont donc
réservés au schéma 2. Les versions inconnues et les mélanges sont refusés.

Extrait privé d’un scénario de schéma 2, limité aux champs utiles au plan.
La zone vide reste une entité à part entière. Les 22 autres cases restent libres.

```json
{
  "schemaVersion": 2,
  "id": "musee",
  "statut": "brouillon",
  "personnages": { "camille": { "nom": "Camille" } },
  "zones": { "bureau": { "nom": "Bureau", "objetsCaches": [] } },
  "plan": {
    "colonnes": 4,
    "lignes": 6,
    "placements": [
      { "type": "personnage", "reference": "camille", "x": 3, "y": 5 },
      { "type": "zone", "reference": "bureau", "x": 1, "y": 0 }
    ]
  }
}
```

- Chaque axe mesure de 1 à 64 cases entières. Cette borne technique limite à
  4 096 cases le travail d’un affichage dense, même pour un JSON presque
  vide. Le dépôt conserve
  ses plafonds de taille et de complexité du JSON.
- L’origine `(0, 0)` est en haut à gauche. Les entiers `x` et `y` augmentent
  vers la droite et vers le bas et restent strictement inférieurs à `colonnes`
  et `lignes` respectivement. Chaque case occupée apparaît une seule fois.
  Un placement contient exactement les quatre champs illustrés.
- Le couple `(type, reference)` désigne une seule entrée du dictionnaire
  correspondant. Il ne peut être placé qu’une fois. Les clés suivent
  `[a-z][a-z0-9_-]{0,63}`, hors clés JSON interdites du dépôt. Les huit
  directions historiques restent valides comme clés opaques de zone.
  Déplacer une zone change seulement ses coordonnées. Ainsi, `fouiller:N`
  et `zone:N` continuent de viser la même zone après déplacement.
- Le dictionnaire `personnages` contient au plus un personnage. Sa clé suffit
  à l’identifier. Le champ racine `personnage` et le champ `id` imbriqué dans
  chaque personnage sont interdits. Un plan complet exige un personnage et le
  placement de toutes les entités déclarées. Seul un `brouillon` peut omettre
  le personnage ou laisser des entités en attente. Les deux dictionnaires et
  la liste de placements restent obligatoires en schéma 2, même vides.
- `normaliserPlan` dans `server/plan-enquete.js` adapte le schéma 1 ou vérifie
  la structure d’un plan 2. Il conserve les autres données privées, y compris
  médias, actions et hooks. Pour le schéma 1, les rangées sont `NO N NE`,
  `O personnage E`, `SO S SE`. Si le personnage existe sans identifiant,
  sa clé devient `laurent`, comme dans le moteur. Les absences dans un
  brouillon laissent des trous. Une enquête 1 prête exige les huit directions.

| Opération du dépôt | Schéma 1 | Schéma 2 |
| --- | --- | --- |
| `lirePlan(id)`, serveur uniquement, brouillons inclus | Adaptation en mémoire vers 2 | Lecture et contrôle structurel |
| `lire(id)` pour le jeu, API par identifiant et images référencées | Enquêtes prêtes et valides | Enquêtes prêtes et valides |
| `lire(id, { inclureBrouillons: true })`, duplication, diagnostic et écritures de l’atelier | Disponibles | Disponibles sur la source privée |
| Catalogue joueur et lancement HTML `/jouer/:id` | Enquêtes prêtes et valides | Enquêtes prêtes et valides |
| Aperçu authentifié avec `lire(id, { apercu: true })` | Brouillons complets et enquêtes prêtes | Brouillons complets et enquêtes prêtes |

`lirePlan` et `lire` renvoient `{ enquete, revision }` sans écrire sur disque.
La révision porte sur le JSON source canonique avant adaptation. Les reçus
et la mémoire de conversation restent liés à cette révision. Modifier les
coordonnées ou le nom affiché conserve les identifiants de scène et les liens
du récit, mais la nouvelle révision exige une nouvelle partie.

`validerEnquete(source)` contrôle le plan complet, y compris pour un brouillon
destiné à être publié. Avec `{ complete: false }`, le contrôle structurel
autorise les placements manquants d’un brouillon. Une enquête prête doit
toujours placer toutes ses entités. Le dépôt vérifie aussi la disponibilité
des images avant de servir le jeu.

En schéma 2, `preparerScenario` extrait une fiche interne `personnage` avec
l’identifiant issu de la clé de `personnages`. Le moteur conserve
`schemaVersion: 2` et accède à chaque zone par sa référence. Cette vue
interne ne doit jamais être enregistrée comme source. Une scène a pour clé
`zone:bureau` ou `personnage:camille`. Les coordonnées ne participent ni aux
événements tels que `fouiller:bureau`, ni aux adresses des hooks et mémoires.

`GET /api/enquetes/:id/scenario` conserve le contrat historique et ajoute,
uniquement pour le schéma 2, `plan` avec `colonnes`, `lignes` et `placements`.
Chaque placement contient seulement `type`, `reference`, `x` et `y`. Le même
plan public aide les agents à situer les zones. Pour rejoindre le bureau,
envoyer par exemple à `POST /api/enquetes/:id/tour` le corps suivant.

```json
{
  "contexte": { "type": "personnage", "id": "camille" },
  "navigation": { "type": "zone", "id": "bureau" },
  "recus": []
}
```

Le mode éditeur active l’aperçu après authentification. La préparation du
scénario et les contrôles du récit et des médias sont communs au jeu et à
l’aperçu. Le navigateur place les destinations par coordonnées. Sans plan,
il utilise la grille historique avec les huit directions.
Voir le [découpage des lots](plan-grille-personnalisable.md).

### Édition et changement de format

Le modèle `initiation` et le brouillon classique restent en schéma 1. Le
modèle `plan` crée un brouillon 4 × 6 vide en schéma 2. Le module pur
`editeur/contrat-plan.js`, réexporté par `server/plan-enquete.js`, est commun
au dépôt et à l’atelier. L’atelier conserve la source native dans son état.
Les valeurs par défaut de l’affichage et la fiche interne du moteur
ne servent jamais de format de conversion.

Ouvrir une enquête, sélectionner une case ou éditer ses textes conserve le
format courant. Le premier changement effectif des dimensions ou des placements
convertit une enquête classique en schéma 2. La sauvegarde envoie la révision
de la dernière source lue. Une révision obsolète est refusée (409), tout comme
un retour du schéma 2 au schéma 1 (400). Sur une enquête prête, seul un
enregistrement explicite remet l’enquête en brouillon. Dupliquer d’abord
permet de conserver une version jouable. Le dépôt vérifie la limite de
1 500 000 octets sur le JSON UTF-8 final, indentation et saut de ligne compris.
Un dépassement renvoie 413 et conserve la dernière version enregistrée.

Retirer une case enlève uniquement son placement. Cette réserve préserve les
textes, objets, actions et hooks sans ajouter de champ au contrat. Pour activer
le brouillon, replacer le personnage et chaque zone. Une zone retirée peut
aussi être supprimée après confirmation, une fois déplacés ses objets et
corrigés ses verrous, contextes et hooks. Une zone sans objet est valide.

### Liens et règles entre objets

| Champ | Relation et effet |
| --- | --- |
| `zones[reference].objetsCaches` | Référence les clés de `objets`. `fouiller` révèle leurs **noms** à l'interprète et au joueur, sans les examiner. |
| `objets[id].observations` | Détails d’ambiance approuvés, alternés lors des examens répétés. Ils ne doivent contenir ni indice verrouillé ni fait inventé. |
| `objets[id].limites` | Réponses prudentes facultatives, ajoutées lorsque l’angle de la question (`date`, `cause`, `identite`, etc.) ne peut pas être établi. |
| `objets[id].ramassable` | Autorise `ramasser`, qui place l’objet dans le sac. Seul un objet du sac peut être `donner` au personnage. |
| `declencheurs["action:id"]` | Convertit un examen, ramassage ou don accepté en un flag privé. Une action peut aussi ne produire aucun flag. |
| `preconditions["action:id"]` | Liste des flags nécessaires pour que ce déclencheur produise son flag ; **tous** sont requis. Sans entrée, aucun prérequis. |
| `connaissances[].requiert` | Sélectionne les faits ajoutés au prompt du personnage quand tous les flags sont **visibles**. |
| `connaissances[].evenementQuandExprime` | Optionnel : le modèle peut signaler qu'il a exprimé ce fait. Le serveur ne signe l'événement qu'après une réponse terminée et seulement s'il était autorisé ; il ne vérifie pas le sens de la phrase. Aucun n'est déclaré dans l'enquête actuelle. |
| `conditionsActions["action:id"].requiertTous` | Verrou d'**autorisation** sur des événements canoniques déjà signés (`examiner:id`, `donner:id` ou identifiant d'un événement de dialogue), et non sur des flags envoyés par le navigateur. Vide dans l'enquête actuelle. |
| `pistesInterrogatoire` | Questions proposées face au personnage, par ordre éditorial, au maximum trois ; `retireSi` les masque lorsqu'un des flags indiqués est visible. Elles ne sont pas envoyées automatiquement. |
| `solution` | Déclaration privée du coupable et des preuves clés. **Actuellement, le débrief ne la lit pas** : elle ne verrouille ni l'accusation ni la note. |
| `debrief` | Questions publiques ; barèmes et seuils privés. Le juge note chaque réponse de 0 à 5 puis le serveur calcule le total et le rang. |

Les clés `objet`, `action:objet` et `flag` doivent être cohérentes entre ces
tables. Un prérequis en cycle sans point d'entrée ne sera jamais acquis. Un
objet avec `apercu` doit avoir un déclencheur d'examen pertinent ; sinon sa
`description` sera servie directement.

La vérification suit aussi les dépendances entre verrous, flags et événements de
dialogue. Elle refuse une action verrouillée par une parole qui ne peut être
produite qu'après le flag de cette même action.

## 3. Graphe de l'enquête actuelle

La scène d'initialisation donne l'introduction, Laurent avec ses `faitsDeBase`
et les huit zones. Les fils « acte », « mobile » et « surprise » peuvent être
explorés dans des ordres variés. Le graphe suivant montre les **préconditions
de révélation** ; il ne prétend pas imposer un parcours de fouille.

```mermaid
flowchart LR
    I[Init] --> T[Examiner la théière : double_tasse]
    I --> G[Ramasser puis donner le grand cru : confiance_gagnee]
    I --> D[Examiner la distinction : reussite_vue]
    I --> L[Examiner la lettre : mobile_dettes]
    I --> P[Examiner le téléphone : controle_vu]
    I --> C[Examiner le cadeau : fete_decouverte]
    T --> R[Examiner ou réexaminer la plaquette : recu_laurent_vu]
    P --> A[Examiner ou réexaminer l'agenda : rdv_eclaircis]
    C --> M[Examiner ou réexaminer le mot : invitation_lue]
    R --> ET{ET}
    G --> ET
    ET --> X[Donner la plaquette ramassée : aveu_acte]
    M --> Y[Donner le mot ramassé : aveu_mobile]
```

Le don du grand cru établit `confiance_gagnee`. Avec le reçu trouvé sur la
plaquette, il permet le flag `aveu_acte` ; le don exige aussi que la plaquette
soit dans le sac. La découverte de la fête rend lisible le mot manuscrit ;
celui-ci, ramassé puis donné, produit `aveu_mobile`.

| Flag visible | Geste d'origine | Effet sur le prompt de Laurent |
| --- | --- | --- |
| `confiance_gagnee` | Donner le grand cru | `confiance` : il se détend et parle de la tisane. |
| `reussite_vue` | Examiner la distinction | `amertume` : sa jalousie de la réussite d'Hélène perce. |
| `controle_vu` | Examiner le téléphone | `controle` : il admet avoir surveillé Hélène. |
| `rdv_eclaircis` | Examiner l'agenda après le téléphone | `rdv_innocents` : ses soupçons d'infidélité tombent. |
| `aveu_acte` | Donner la plaquette après reçu et confiance | `trouble_acte` : il ne sait expliquer l'achat des somnifères. |
| `aveu_mobile` | Donner le mot après avoir lu la fête | `effondrement` : il admet la jalousie possessive. |

`double_tasse`, `recu_laurent_vu`, `fete_decouverte`, `invitation_lue` et
`mobile_dettes` servent également de préconditions, de pistes ou de preuves
déclarées, même s'ils ne correspondent pas chacun à une nouvelle entrée de
`connaissances`. `solution.preuvesRequises` nomme actuellement
`recu_laurent_vu`, `fete_decouverte` et `mobile_dettes` ; cette liste décrit
les trois fils attendus mais ne commande pas le débrief.

Le débrief actuel demande **qui** a tué Hélène, **comment**, **pourquoi** et
**ce qu'elle préparait réellement**. Il accepte ces réponses même si le joueur
n'a pas parcouru tous les fils ; le juge applique les barèmes privés, puis les
seuils de `debrief.rangs` au total sur 20.

**Exemple d'ordre :** examiner la plaquette, puis la théière, donne au joueur
d'abord l'aperçu de la plaquette. `deriverEtat` retrouve les deux flags par
résolution à point fixe, quel que soit l'ordre de ces examens. Toutefois
`deriverFlagsVisibles` n'ajoute `recu_laurent_vu` au prompt et aux pistes
qu'après un **nouvel examen** de la plaquette. On peut donc concevoir le graphe
de déduction comme commutatif sans prétendre que les textes vus ou les dialogues
produits par deux parcours soient identiques.

## 4. Parcours d'une requête et contexte des agents

```mermaid
flowchart LR
    J[Joueur] --> F[Interface : contexte, journal, reçus]
    F --> I[Interprète : intention structurée]
    I --> V[Validation et capacités serveur]
    V --> E[Événement signé]
    E --> S[État dérivé : sac, actions, flags]
    S --> N[Narration et pistes visibles]
    S --> C[Prompt du personnage si dialogue]
    F --> B[Réponses au débrief]
    B --> U[Juge et barème serveur]
```

1. `GET /api/enquetes/:id/scenario` envoie la **projection publique** : titre, introduction,
   nom et visuels du personnage, descriptions des zones et questions du débrief.
   La liste des objets cachés, les conditions, les connaissances, la solution
   et les barèmes restent côté serveur.
2. Le joueur observe une zone ou écrit librement. `/api/interpreter` reçoit un
   catalogue public limité aux zones et aux **objets déjà rencontrés** ; il
   propose `observer`, `interagir`, `dialoguer` ou `clarifier`. Sa décision n'est
   pas une autorisation.
3. `/api/interagir` valide l'intention et le contexte, vérifie la chaîne de reçus
   HMAC, puis `server/capacites.js` vérifie portée spatiale, inventaire et
   éventuels verrous d'action. Le serveur signe un événement accepté, recalcule
   l'état et renvoie narration, objets connus, sac et pistes visibles.
4. `/api/chat` exige le contexte du personnage. Le prompt contient sa
   personnalité, ses faits de base et uniquement les connaissances débloquées
   par les **flags visibles**. L'historique fourni est limité aux échanges du
   canal de l'interlocuteur courant ; il ne donne aucun droit de progression. Une déclaration
   structurée du personnage peut produire un reçu de dialogue après sa réponse.
5. `/api/debrief` reçoit les réponses ouvertes et transmet au juge les questions
   avec leurs barèmes privés. Le score ne dépend actuellement ni des reçus ni
   de `solution.preuvesRequises`.

| Agent ou service | Contexte qu'il reçoit aujourd'hui | Ce qu'un nœud A/B/C peut y ajouter |
| --- | --- | --- |
| Interprète d'actions | Zones publiques, contexte observé, sac et objets rencontrés | De nouveaux **noms/alias publics** après une fouille ; aucune règle ou révélation secrète. |
| Personnage dialoguant | Identité, personnalité, faits de base, historique de son canal | Le `texte` d'une ou plusieurs `connaissances` dont tous les flags sont visibles. |
| Juge du débrief | Questions, barèmes et réponses du joueur | Rien de dynamique dans le format actuel : le barème est fixe. |

Le navigateur conserve les reçus opaques mais ne décide pas des flags. Les
reçus sont liés à une partie et signés par une clé éphémère du serveur ; un
redémarrage rend la chaîne précédente inutilisable. Le dialogue généré varie
avec le parcours et la formulation du joueur, même lorsque l'ensemble final
des flags est identique.

## 5. Écrire une autre enquête avec ce format

1. Définir la question finale, les fils de preuve et les flags qui attestent
   chaque découverte. Dessiner les dépendances comme un graphe **sans cycle
   bloquant**, en séparant les branches indépendantes des préconditions `ET`.
2. Donner un identifiant stable à chaque objet et le placer dans une des huit
   zones. Fournir ses textes `apercu`/`description`, son éventuel alias et
   `ramassable`. Toute clé de `objetsCaches` doit exister dans `objets`.
3. Relier les gestes aux flags avec `declencheurs`, puis déclarer les vrais
   prérequis dans `preconditions`. Prévoir un second examen pour toute
   révélation qui peut être abordée trop tôt.
4. Écrire les `connaissances` comme des ajouts de contexte ciblés, jamais comme
   un résumé de tous les secrets. Définir les pistes, les questions et les
   barèmes du débrief. Garder les révélations et la solution dans le JSON privé
   sous `data/enquetes/`, et les images sous `public/images/enquetes/<id>/`.
5. Vérifier les parcours dans plusieurs ordres : A→B, B→A, branches parallèles,
   action trop tôt puis répétée, don avant/après ramassage. Vérifier aussi que
   `/api/enquetes/:id/scenario` et le catalogue de l'interprète ne divulguent aucun secret.

Pour créer une autre enquête, lancez `npm run editor` puis ouvrez
`http://127.0.0.1:3001/editeur/`. L'atelier peut démarrer un brouillon vide ou
dupliquer Hélène. Il enregistre le JSON privé et les images dans des dossiers
propres à l'enquête. Les reçus de partie sont liés à
l'identifiant et à la révision du JSON, et une modification demande une nouvelle
partie de test.

## 6. Limites et évolutions possibles

Le graphe ci-dessus peut devenir un modèle d'auteur explicite : chaque nœud
aurait un `id`, une ou plusieurs actions qui l'attestent, des prérequis
`requiertTous`, puis des **projections par destinataire** (joueur, personnage,
interprète, juge). Par exemple, un nœud `recu_laurent_vu` pourrait produire
une description d'objet pour le joueur et une piste d'interrogatoire, sans
livrer sa condition d'activation à l'interprète. Le moteur calculerait les
acquis comme un ensemble monotone
et déduirait chaque projection de cet ensemble et des événements réellement
vus/entendus. Cette forme n'existe pas encore dans le JSON versionné : aujourd'hui
elle est répartie entre `declencheurs`, `preconditions`, `connaissances` et
`pistesInterrogatoire`.

Le jeu fonctionne localement avec un seul plan et un interlocuteur.
Les évolutions suivantes restent possibles.

- plusieurs personnages ou plusieurs lieux dans une même enquête ;
- davantage d'émotions ou de représentations du personnage ;
- définir si le débrief doit être libre à tout moment ou dépendre des preuves
  réellement découvertes, puis relier `solution` à cette règle si nécessaire ;
- préciser les effets autorisés par agent, afin qu'un nœud puisse enrichir un
  ou plusieurs contextes sans exposer les conditions futures au modèle qui
  interprète les actions.

Le graphe affiché par l'atelier est dérivé du JSON existant. Il ne crée pas
encore une entité générique de nœud partagée par tous les agents. La
progression reste définie par `declencheurs`, `preconditions`,
`conditionsActions`, `connaissances` et `pistesInterrogatoire`.

Le [plan de l'éditeur local](superpowers/plans/2026-09-17-editeur-local-enquetes.md)
décrit une première interface permettant de créer et de tester ces enquêtes.

## Extension V1 : contextes et hooks des agents

Les champs suivants sont facultatifs. Une enquête existante ne change pas.
Les faits privés ne sont jamais exposés dans `/scenario` ni dans le jeton de
conversation. Un hook est rejoué sur les événements réellement signés, dans
leur ordre ; les conditions sont vérifiées au moment de son événement.

```json
{
  "faitsHistoire": {
    "objet_presente": { "texte": "Le joueur vous a présenté l’objet." }
  },
  "contextesScenes": {
    "personnage:laurent": { "personnage": [], "exploration": [] },
    "zone:O": { "exploration": [] }
  },
  "hooksHistoire": [{
    "id": "partager_objet",
    "apres": "donner:objet_ramassable",
    "requiertTous": [],
    "destinataire": { "sceneId": "personnage:laurent", "role": "personnage" },
    "ajouterFaits": ["objet_presente"]
  }]
}
```

Remplacer l’exemple `objet_ramassable` par un identifiant réel. `apres` accepte
`fouiller:zone`, `examiner:objet`, `ramasser:objet`, `donner:objet` ou
`dialogue:evenementQuandExprime`. `requiertTous` référence les flags déclarés.
Les références de faits, scènes, événements et rôles sont validées. Un rôle
`personnage` cible uniquement la scène du personnage ; `exploration` est un
canal distinct. Les effets sont idempotents, adressés à leur seul destinataire,
et ne créent aucun flag ni droit d’action. Examiner ne transmet aucun nouveau
fait au personnage sans effet auteur ; les `connaissances` historiques continuent
à suivre leurs conditions existantes. La simulation des connaissances dans
l’atelier reste historique ; vérifier les hooks avec la prévisualisation de partie.

Dans l’atelier, les opérations de renommage d’objet et de flag mettent également
à jour `apres` et `requiertTous` des hooks. Les identifiants de faits d’histoire
appartiennent à un registre distinct et ne sont pas renommés avec les flags.
