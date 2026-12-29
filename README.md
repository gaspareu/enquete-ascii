# Enquête ASCII — framework d'enquêtes conversationnelles

Outil de création d'enquêtes web rétro en français, actuellement local. Chaque
enquête définit un plan personnalisable, des zones à fouiller, un interlocuteur, des objets, des faits de
progression et un débrief. L'affaire d'Hélène reste l'exemple fourni. Le
dialogue est généré par Claude et le personnage ne reçoit que les connaissances
que les actions du joueur ont réellement révélées.

## Cible du projet

Permettre à un auteur qui ne code pas de créer une enquête dans son navigateur,
de la tester et de la partager par lien. L’atelier fonctionne actuellement
localement ; les comptes, le stockage hébergé et le partage privé restent à
construire. Le [plan de réalisation web](docs/plan-atelier-web.md) et le
[backlog](BACKLOG.md) détaillent les lots et leurs critères d’acceptation.
Le moteur garde les secrets et la progression côté serveur. Cette première
version accepte une pièce et un interlocuteur central par enquête.

## État actuel

Le socle jouable et l'atelier local sont en place :

- exploration de huit zones autour d'un interlocuteur central, objets examinables
  et inventaire, décrits en langage libre à un agent d'interprétation dédié ;
- scénario à embranchements : les interactions acceptées produisent des reçus
  HMAC chaînés ; le serveur en dérive inventaire, flags et révélations sans
  exposer les secrets au navigateur ;
- dialogue Claude en streaming, contextuel : l'interlocuteur ne reçoit que les
  échanges tenus face à lui ;
- débrief final noté par un second appel au modèle, avec score, rang et retours ;
- mode vocal optionnel : synthèse ElevenLabs pour les réponses et saisie par
  micro quand le navigateur propose Web Speech API ;
- sélection des enquêtes prêtes et atelier de création pour les brouillons ;
- journal lisible, relecture préservée pendant le streaming et saisie multiligne
  avec Envoyer (Entrée envoie, Maj+Entrée insère une ligne) ;
- tests automatisés et seuils de couverture appliqués.

Le suivi du journal et le clavier de la saisie sont isolés dans
`public/journal-scroll.js` et `public/saisie-chat.js`.

Le chantier produit en cours est **T-11** : rendre les observations d'objets
plus précises et immersives. Son cadrage et ses critères d'acceptation vivent
dans le [backlog](BACKLOG.md).

## Prérequis

- [Node.js](https://nodejs.org) 18 ou plus (testé sur Node 22) ;
- une clé API Anthropic pour le dialogue et le débrief ;
- facultativement, un compte ElevenLabs pour la voix du personnage.

## Installation et lancement

```bash
npm install
cp .env.example .env
npm start
```

Ouvrez ensuite <http://127.0.0.1:3000> pour choisir une enquête prête. Le jeu écoute uniquement sur la boucle locale.

### Créer une enquête localement

Dans `.env`, définissez `MOT_DE_PASSE_ATELIER` avec un mot de passe unique
d’au moins 16 caractères. Gardez cette valeur hors de Git. Arrêtez d’abord
`npm start` si le jeu tourne déjà. La commande suivante démarre les deux
serveurs sur la boucle locale.

```bash
npm run editor
```

Ouvrez <http://127.0.0.1:3001/editeur/> et saisissez le nom d’utilisateur
`auteur` et le mot de passe configuré. L’atelier et ses aperçus utilisent
`PORT_ATELIER` (3001). Le lien destiné aux joueurs utilise `PORT` (3000).
Choisissez deux ports distincts. Ne publiez pas ces serveurs sur Internet.
Le navigateur peut retenir les identifiants HTTP. Sur un ordinateur partagé,
utilisez des profils distincts et fermez la session auteur avant de céder le poste.

Créez un brouillon ou dupliquez
l'exemple d'Hélène. Pour commencer, choisissez **Une enquête courte à personnaliser** :
le modèle « Le médaillon disparu » contient un personnage, deux indices et une
révélation qui exige de les avoir examinés tous les deux. Sa création ne fait
aucun appel IA et ne nécessite aucune image. Vous pouvez aussi choisir
la grille classique 3 × 3 à compléter ou une **Grille vide 4 × 6 personnalisable**.

Dans **Plan de l’enquête**, réglez séparément les colonnes et les lignes
(de 1 à 64), puis cliquez sur **Appliquer**. Glissez un personnage ou une
zone sur une case libre. Au clavier ou sur écran tactile, choisissez d’abord
la case, puis **+ Personnage** ou **+ Zone**. Les flèches déplacent le focus
et Entrée sélectionne la case. Sa fiche s’ouvre sous le plan.

**Déplacer ou échanger** attend une seconde case. **Retirer du plan** conserve
le contenu en réserve. Avant de réduire le plan, déplacez ou retirez les cases
signalées. Pour publier, replacez le personnage et chaque zone, ou supprimez
les zones en réserve après avoir corrigé les liens indiqués. Une zone peut
rester vide d’objets.

Modifier la disposition d’une enquête classique la convertit au nouveau
format. Dupliquez une enquête prête avant de modifier son plan pour conserver
l’original. Seul un enregistrement manuel la remet en brouillon.

Dans l’atelier, ouvrez **Bien commencer** pour passer de la vérité de l’histoire
aux indices, aux révélations et au test. Renseignez les sections, puis utilisez
**Enregistrer**, **Vérifier l'enquête** et **Prévisualiser la partie**.
L’aperçu ouvre le même plan que le jeu dans un nouvel onglet. Les cases
libres conservent leur place et seules les destinations sont cliquables.
Sur les grands plans, faites défiler la grille pour atteindre les bords.
Choisissez **Marquer prête** pour que l’enquête apparaisse au catalogue local.
Les brouillons restent privés. Le partage web n’est pas encore disponible. Hélène est en lecture seule, mais duplicable.
Les portraits et les illustrations sont facultatifs : sans image, le jeu affiche
le visage ASCII et la description de la zone.

Dans **Plan de l’enquête**, choisissez une zone puis **Ajouter des éléments avec l’IA**.
Indiquez de 1 à 8 objets et, si besoin, une instruction particulière. Anthropic
utilise le titre, l'introduction, le nom du personnage et le contexte de cette
zone pour proposer des objets avec leur description, deux détails d’ambiance anodins
et leur caractère ramassable. Relisez ces propositions dans **Objets**, où les
réponses prudentes aux dates, causes ou identités inconnues peuvent aussi être
rédigées, puis enregistrez le brouillon. La
génération nécessite `ANTHROPIC_API_KEY` et ne crée pas de règles de progression.

Les scénarios sont enregistrés sous `data/enquetes/<id>/scenario.json` et les
images importées sous `public/images/enquetes/<id>/`. L'API d'écriture n'existe
que dans le mode éditeur lié à `127.0.0.1`. Les brouillons et les secrets ne
sont pas servis dans le catalogue public. Une partie de prévisualisation utilise
la révision enregistrée : après une modification, relancez une nouvelle partie.
Pour enregistrer ou activer une enquête via l’API, envoyez la dernière révision
dans `X-Editor-Revision`. Une révision manquante entraîne une réponse HTTP 428,
une révision périmée une réponse 409. Conservez vos modifications avant de
rouvrir le projet. Un retour en brouillon retire la partie et ses images du
serveur joueur. Les copies déjà téléchargées restent sur les appareils.

Le [format des enquêtes](docs/FORMAT-ENQUETE.md) explique chaque objet et le
graphe de progression ; le [plan de l'atelier](docs/superpowers/plans/2026-09-17-editeur-local-enquetes.md)
décrit les choix de cette première version.

Complétez au minimum ce fichier `.env` :

```dotenv
ANTHROPIC_API_KEY=sk-ant-...
MODEL=claude-sonnet-5-5
PORT=3000
```

Le modèle par défaut est Sonnet 5.5. Les appels utilisent `between_tools` et un
effort `low` pour conserver les budgets de réponse courts. Sonnet 5.5 utilise
le choix d’outil `auto` ; les résultats restent validés côté serveur. Le budget
de l’interprète est de 512 tokens pour éviter les décisions tronquées.
Les demandes locales privilégient la zone courante et le sac. Une cible absente
ne provoque pas de déplacement implicite ; seuls les déplacements explicitement
demandés permettent de changer de zone.

Sans `ANTHROPIC_API_KEY`, l'interface et les décors démarrent quand même, mais
l'interprète d'actions, le dialogue et le débrief indiquent qu'ils sont
indisponibles. La clé reste côté serveur et `.env` est ignoré par git.

### Voix et micro (facultatifs)

Ajoutez ces variables pour activer la synthèse vocale de l'interlocuteur :

```dotenv
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=
ELEVENLABS_MODEL=eleven_multilingual_v2
```

La voix est activée volontairement par le joueur ; sans cette configuration, le
jeu texte fonctionne normalement. Le bouton micro utilise Web Speech API et est
masqué quand elle n'est pas disponible. L'audio du joueur ne passe jamais par ce
serveur, mais certains navigateurs peuvent l'envoyer à leur propre service de
transcription : vérifiez leur politique avant de l'utiliser.

## Jouer

- Écrivez simplement ce que vous observez, faites ou demandez : « Qu'est-ce qu'il
  y a sur le bureau ? », « Je prends le grand cru » ou « Demandez à Laurent
  pourquoi il ment. » L'interprète ouvre la bonne scène, déclenche une action ou
  revient à Laurent ; en cas d'ambiguïté, il vous demande de préciser.
- Après une fouille, demandez plus de détails sur un objet trouvé. L'examen
  affiche une observation propre à cet objet dans le journal. Si le scénario ne
  permet pas de dater un état, la réponse le dit sans inventer de date.
- Le plan reste un raccourci pour observer une zone. Sa case verte indique toujours
  la scène affichée.
- Laurent ne reçoit que les demandes qui lui sont destinées. Ses réponses
  apparaissent en streaming et il retrouve uniquement vos précédents échanges
  avec lui.
- Prenez vos notes au fur et à mesure, puis choisissez `⚖ ACCUSER` pour répondre
  au débrief final et obtenir votre score.

Indice de départ : Laurent tient à ses grands crus. Trouvez sa bouteille et voyez
ce qu'il laisse échapper.

## Architecture

```
data/enquetes/      scénarios JSON privés et versionnés ; Hélène est l'exemple fourni
data/scenario.js    scénario historique conservé pour les anciennes routes
editeur/            atelier local de création (HTML/CSS/JS ESM)
server/             dépôt, validation, Express, reçus HMAC, progression et dialogue
public/             jeu et sélection des enquêtes (HTML/CSS/JS ESM, sans build)
test/               tests Vitest unitaires et de routes
docs/superpowers/   décisions de conception et plans historiques
```

Le navigateur conserve un contexte observé, un journal visuel et une chaîne de
reçus opaques. Un agent serveur dédié traduit le langage libre en une décision
structurée, sans recevoir les indices ou règles secrets. Après chaque action
autorisée, le serveur signe un événement HMAC chaîné. À chaque requête suivante,
il vérifie la chaîne puis dérive le sac, les objets déjà rencontrés, les flags et
les actions effectivement réalisées. `server/capacites.js` est l'unique arbitre
des règles spatiales et des conditions de progression ; une cible hors zone ou
hors inventaire ne peut donc pas être lue.

Pour une question sur un objet connu, l'interprète fournit seulement une cible
et un angle de question (`aspect`, `date`, `cause`, `identite`, `autre`). Le serveur
valide l'examen, puis compose une réponse avec la description actuellement
autorisée et un détail d'ambiance approuvé dans le scénario. Aucun texte d'objet
n'est envoyé à l'interprète et aucun second appel IA n'est nécessaire.

Le journal affiché reste global, mais le navigateur ne transmet à Claude que les
tours canalisés vers l'interlocuteur courant, et la route de dialogue exige le contexte central. Le scénario
complet, la solution, les conditions, les événements futurs, le barème et les
révélations restent côté serveur.

Les routes publiques sont :

- `GET /api/scenario` : vue sans secret du scénario ;
- `POST /api/interpreter` : transforme un message libre en observation,
  interaction, dialogue ou demande de précision ;
- `POST /api/interagir` : exécute une intention autorisée dans le contexte observé
  et renvoie narration, nouveaux reçus, sac et objets déjà rencontrés ;
- `POST /api/chat` : réponse Claude en Server-Sent Events ;
- `POST /api/debrief` : notation finale ;
- `POST /api/voix` : MP3 ElevenLabs, si configuré.

## Modifier l'enquête

Le contenu est centralisé dans [`data/scenario.js`](data/scenario.js) : personnage,
zones, objets, connaissances conditionnelles, déclencheurs, préconditions,
conditions d'action et questions de débrief. Gardez les secrets dans ce fichier et
ajoutez les tests qui garantissent qu'ils ne figurent ni dans la vue publique ni
dans un prompt trop tôt.

Le [format détaillé de l'enquête](docs/FORMAT-ENQUETE.md) décrit les types,
les interactions et le graphe de progression de l'enquête actuelle, ainsi que
les éléments à généraliser pour accueillir plusieurs enquêtes.

Pour verrouiller une action, ajoutez une condition secrète utilisant tous les
événements canoniques nécessaires, par exemple fictif :

```js
conditionsActions: {
  "examiner:objet_fictif": {
    requiertTous: ["personnage_a_demande_objet", "indice_fictif_identifie"],
  },
}
```

Une connaissance déjà débloquée peut déclarer l'événement qu'elle produit si le
personnage l'exprime réellement :

```js
{
  id: "fait_fictif",
  texte: "…",
  requiert: ["indice_deja_acquis"],
  evenementQuandExprime: "personnage_a_demande_objet",
}
```

Ces exemples ne sont pas intégrés à l'enquête. Claude ne reçoit que les événements
attachés aux connaissances déjà injectées dans son prompt ; le serveur ignore tout
autre identifiant.

Les règles de contribution, le codemap détaillé et les conventions de sécurité
sont dans [CLAUDE.md](CLAUDE.md). Le design system est décrit dans
[public/DESIGN-SYSTEM.md](public/DESIGN-SYSTEM.md).

## Qualité

```bash
npm test
npm run coverage
npm run test:watch
```

La configuration applique des seuils de couverture de 80 % (lignes, fonctions et
instructions) et 75 % (branches).

## Feuille de route

La source de vérité est [BACKLOG.md](BACKLOG.md). Les specs et plans livrés sont
archivés dans `docs/superpowers/`; l'historique des changements reste dans git et
les pull requests.

### Chat orchestré par scène

Le navigateur affiche la demande immédiatement et envoie un seul `POST /tour`.
Le serveur choisit le profil de la zone courante, valide ses intentions avec le
moteur existant et diffuse le contexte, les observations, la parole, les reçus
et une mémoire signée. Chaque événement `progression` joint les reçus et leur
mémoire correspondante dans une trame SSE complète, utilisable après une coupure
réseau. La navigation par le plan ne sollicite aucun modèle.
Chaque scène garde sa conversation locale ; le personnage possède un canal de
parole distinct. Un transfert transmet la demande initiale, sans l’historique
de la scène quittée. Les anciennes routes restent compatibles.

`MODELE_SCENE_PERSONNAGE` utilise Sonnet 5.5 par défaut (ou `MODEL`).
`MODELE_SCENE_EXPLORATION` utilise Haiku 4.5 en attendant Haiku 5.5. Le serveur
vérifie les modèles configurés au démarrage et refuse une configuration inaccessible.
La clé reste dans `.env`. Redémarrer le serveur après changement de configuration.

Les champs optionnels `faitsHistoire`, `contextesScenes`, `hooksHistoire` permettent
à l’auteur de définir des effets privés adressés à une scène et un rôle. Ils sont
éditables dans « Dialogue et pistes » et validés avant la mise à disposition de
l’enquête. Les connaissances conditionnelles historiques sont conservées.
Voir [le format](docs/FORMAT-ENQUETE.md) et [le plan](docs/plan-agents-par-scene.md).
La V1 adapte les huit zones et le personnage ; les vraies pièces et personnages
multiples sont différés. La mémoire est bornée (12 entrées par canal, 48 au total,
90 Ko de contenu UTF-8) et contient uniquement des échanges publics ; sa signature
n’est pas un chiffrement. Aucun gain de coût ou de latence n’est présumé.

### Reprise locale d’une enquête

Le jeu reprend automatiquement la dernière partie dans le même navigateur pour la même version de l’enquête. Le journal des 500 dernières entrées est conservé en clair sur cet appareil. Sur un ordinateur partagé, utilisez **Recommencer** pour effacer votre partie. **Rejouer** après le verdict repart également de zéro. Gardez un seul onglet de jeu ouvert par enquête.

Au premier démarrage, le serveur crée une clé privée dans `.cle-progression`, hors du dossier public. En environnement partagé ou sans disque persistant, définissez `CLE_PROGRESSION` avec 32 octets aléatoires encodés en 64 caractères hexadécimaux. Utilisez la même valeur sur les instances d’un environnement et conservez-la dans un gestionnaire de secrets. Changer cette clé invalide les parties enregistrées. Le [plan de reprise](docs/priorite-2.md) détaille les limites.


### Confidentialité sur un ordinateur partagé

Avant de sélectionner une enquête, cochez **Jouer sans lire ni enregistrer**
pour lancer une partie avec `?prive=1`. Cette partie ne lit ni ne remplace le
journal et le carnet persistants. Les échanges nécessaires au jeu continuent
de transiter par le serveur et les services IA configurés. Fermez l’onglet
à la fin de la partie.

En mode normal, fermez les autres onglets de jeu avant d’utiliser **Recommencer**.
L’effacement concerne la partie et les notes de toutes les révisions de cette
enquête dans ce profil et sur cette origine. En cas d’échec, vérifiez les
permissions de stockage puis réessayez. Les données d’une autre adresse
(par exemple `localhost` au lieu de `127.0.0.1`) restent séparées.
Les anciens reçus de la route historique `/api` sans révision nécessitent
une nouvelle partie. Les enquêtes nommées conservent leur mécanisme de reprise.

La CI exécute `npm audit --include=dev --audit-level=low` après installation.
Toute alerte npm, y compris dans les outils de test, ou une indisponibilité
du service d’audit fait échouer le contrôle.
