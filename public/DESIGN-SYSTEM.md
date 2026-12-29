# Design System — Enquête ASCII

Identité : **terminal/CRT phosphore**. Monochrome ambre sur fond sombre, accents
vert phosphore, police à chasse fixe, coins nets (pas d'arrondi), art ASCII dans
des `<pre>`. Tout doit évoquer un vieux moniteur à tube.

> **Source de vérité = [tokens.css](tokens.css).** Aucune valeur brute de couleur,
> typographie, espacement ou durée ne doit être écrite en dur dans
> [style.css](style.css), [enquetes.css](enquetes.css) et
> [../editeur/style.css](../editeur/style.css) : on référence toujours une variable `--*`. Seules les
> dimensions structurelles de la grille (`rem`/`vh` de `grid-template`, `100vh`)
> restent inline. Ce fichier documente le « pourquoi ».

Ce DS est conçu pour être **ingéré par Claude Design** (lecture du CSS du repo) afin
que les itérations front restent cohérentes avec l'esthétique.

## Couleurs

| Token | Rôle |
|---|---|
| `--c-fond` | Fond global de l'écran |
| `--c-fond-panneau` | Fond des panneaux (`section`) |
| `--c-surface` / `--c-surface-survol` | Cases du plan, objets du sac (+ survol) |
| `--c-bouton` / `--c-bouton-survol` | Boutons d'action (+ survol) |
| `--c-ambre` | Texte principal |
| `--c-ambre-faible` | Texte secondaire, désactivé, titres |
| `--c-vert` | Accent : invite `>`, art ASCII, case active du plan |
| `--c-erreur` | Danger : « Accuser », erreurs |
| `--c-bordure` | Traits et contours |

Contraste : l'ambre/vert sur fond sombre doit rester lisible **même avec la lueur
CRT activée**. Ne pas introduire de couleur hors palette sans l'ajouter aux tokens.

## Typographie

Police unique à chasse fixe (`--police`). Deux tailles : `--taille-base` (corps,
dialogue, saisie) et `--taille-petite` (titres `h2`, cases du plan). Titres en
`--c-ambre-faible`, espacés (`--interlettre-titre`), soulignés d'un trait pointillé.

## Espacement

Échelle `--esp-xs` (4px) → `--esp-3xl` (24px). Utiliser un cran de l'échelle plutôt
qu'une valeur arbitraire. Gouttières de la grille de jeu : `--esp-md`.

## Composants

- **Panneau** (`section`) : fond `--c-fond-panneau`, contour `--trait solid --c-bordure`.
- **Titre de panneau** (`h2`) : petit, ambre faible, souligné pointillé.
- **Bouton d'action** : fond `--c-bouton`, contour `--c-ambre-faible`. Variante
  danger (« Accuser ») : texte et contour `--c-erreur`.
- **Case du plan / objet du sac** : fond `--c-surface`, survol `--c-surface-survol` ;
  La case du contexte affiché est en `--c-vert`, et le centre (l'interlocuteur)
  reste cliquable pour revenir au face-à-face.
- **Modale** : voile sombre + boîte `--c-fond-panneau` contour `--c-ambre`.
- **Invite de saisie** : caret `>` en `--c-vert`, champ sans bordure ni fond.
  Le champ est un textarea court (2 lignes), nommé « Votre message », avec une
  aide clavier associée et un bouton « Envoyer ». Entrée envoie, Maj+Entrée
  conserve un saut de ligne ; une composition clavier ne soumet jamais de message.
  Champ, micro et bouton d’envoi sont désactivés pendant une demande.
  La hauteur reste bornée par `--hauteur-saisie-min` et `--hauteur-saisie-max`.
  Sa consigne est universelle : le joueur peut décrire librement ce qu'il
  observe, fait ou demande. Une attente courte et accessible indique que
  l'interprète comprend la demande ; elle ne doit jamais être confondue avec
  l'attente de réponse de l'interlocuteur, réservée au dialogue SSE.
- **Illustration de zone** : les scènes fournies par le scénario remplacent l'art
  ASCII dans le panneau principal. Elles remplissent toute la zone de scène, sans
  marge ni bordure interne, et sont affichées sans lissage (`image-rendering:
  pixelated`).
- **Mode mobile** : sous `48rem`, la grille devient une colonne : scène, dialogue,
  puis plan et sac. Ils restent côte à côte sur la grille classique. Un plan libre
  occupe toute la largeur au-dessus du sac. La scène conserve le ratio
  `--ratio-scene-mobile`, calé sur les illustrations les plus larges : le portrait
  entier ou l'illustration utilise donc toute la hauteur de scène, sans recadrage.
  Le dialogue reçoit sa propre piste minimale
  (`--hauteur-dialogue-mobile-min` / `--hauteur-dialogue-mobile`) ; la page défile
  ensuite pour accéder au plan et au sac, sans réduire la scène ni créer de
  débordement horizontal. La hauteur dynamique de la vue est employée avec le repli
  `100vh` afin que les barres de Safari mobile ne masquent pas le contenu.
- **Portrait de l'interlocuteur** : un portrait pixel art peut remplacer le visage
  ASCII lors du face-à-face. Son expression évolue après les réponses du chat et
  le `figure` occupe toute la hauteur de la scène. L'image remplit cette zone avec
  `object-fit: contain` : le ratio et l'illustration complète sont conservés, les
  éventuelles marges latérales restent le fond de scène, sans carte ni bordure.
- **Journal d'interrogatoire** : chaque tour est un élément sémantique construit
  par nœuds DOM (`textContent`, jamais HTML injecté). L'interlocuteur est à gauche, le
  joueur à droite. La prose de scène et les examens sont alignés à gauche, droits
  et en ambre principal, avec un repère discret « Scène » ou « Observation »
  et un filet latéral. Leur largeur de lecture est bornée par
  `--largeur-observation-max` (68 caractères) et la largeur disponible. Les erreurs
  sont identifiées par « Information », les clarifications par « Précision ».
  Les états temporaires utilisent `.tour--attente`, sans repère de prose, atténués
  et en italique ; ils restent distincts des descriptions à lire.
  La largeur maximale d'un tour passe par `--largeur-tour-max`; le contenu garde
  ses retours de paragraphe avec `white-space: pre-wrap`. Une didascalie de l'interlocuteur
  validée par le serveur est un nœud `<em>` décoratif distinct de sa parole ; elle
  n'est jamais fusionnée à l'historique ni à la synthèse vocale.
  Le défilement suit les nouveaux tours tant que le joueur reste près du bas.
  Dès qu’il remonte pour relire, l’attente et les fragments SSE préservent sa
  position. Le bouton « Nouvelle réponse » apparaît à l’arrivée d’une réponse ;
  il revient au bas, réactive le suivi et place le focus sur le journal.
  Le journal est accessible au clavier ; un focus visible accompagne journal
  et champ. La piste desktop utilise `--hauteur-dialogue-desktop` pour garder
  assez de place malgré la saisie multiligne.
  Les réponses aux examens d'objets restent dans ce journal et ne sont pas
  répétées dans une modale ; les tours de scène ne sont pas envoyés à Laurent.
- **Pistes d'interrogatoire** : sous le compositeur, `#pistes` ne présente que les
  questions déjà autorisées par le serveur et seulement en face-à-face avec l'interlocuteur.
  Chaque question est un bouton `.piste-interrogatoire` pleine largeur, discret (ambre
  faible / surface), accessible au clavier ; son activation préremplit le champ puis
  le focalise, sans jamais envoyer le message. Les pistes sont masquées lors de la
  fouille d'une zone et quand le serveur n'en fournit aucune.
- **Formulaire de débrief & écran de score (T-06)** : dans la modale, l'accusation
  ouvre un **formulaire de débrief** — un `<textarea>` par question (fond `--c-surface`,
  contour `--c-bordure`, focus → `--c-ambre`), libellés en `--c-ambre-faible` /
  `--taille-petite`. À la soumission, son état accessible (`role=status`) annonce
  l'analyse et désactive le seul bouton de verdict, sans effacer les réponses. Une
  erreur réactive ce bouton et laisse le formulaire intact. En cas de réussite, la
  modale affiche un débrief structuré : rang, score, puis une évaluation, la
  justification et, si le juge le fournit, l'élément à approfondir pour chaque
  hypothèse. `--hauteur-modale-max` assure que les quatre réponses restent lisibles
  sur petit écran. Aucune valeur brute : tout passe par les tokens ; `resize: vertical`
  reste la seule dimension structurelle.
- **Boutons icône du dialogue — micro & voix (T-07)** : `.btn-icone` (`#btn-micro`,
  `#btn-voix`), fond `--c-surface`, contour `--c-bordure`, survol `--c-surface-survol`.
  États : `#btn-voix.actif` (voix activée) en accent `--c-vert`, texte et contour —
  même accent que la case active du plan ; `#btn-micro.ecoute` (micro en écoute) en
  `--c-erreur` avec une pulsation discrète (`@keyframes pulser`, durée
  `--duree-clignotement`), neutralisée sous `prefers-reduced-motion` par la règle `*`
  déjà en place. Aucune valeur brute introduite : tout vient des tokens existants.
- **Sélection des enquêtes** : cartes cliquables à contour `--c-bordure`, titre
  et description textuels. Elle ne montre que les enquêtes prêtes ; son rendu
  utilise les mêmes tokens que le jeu.
- **Atelier local** : formulaires en panneaux et cartes, navigation par onglets
  accessibles au clavier, plan personnalisable, graphe des faits et liste équivalente.
  Le plan auteur affiche les cases libres en pointillés avec un signe `+`.
  La sélection utilise `aria-pressed` et `--c-vert`. Une réduction impossible
  signale les cases concernées avec `aria-invalid` et `--c-erreur`. La grille
  défile dans son panneau et conserve des cibles de 4rem au minimum.
  Les diagnostics pointent vers leur champ. Sous `48rem`, les colonnes deviennent
  une seule colonne et les onglets restent défilables.
  Le point de départ propose un modèle court, une grille classique ou un plan vide. Le guide
  « Bien commencer » utilise un `details` natif, une liste ordonnée et des boutons
  vers les onglets ; le focus rejoint l’onglet choisi. Son état ouvert est
  conservé pendant la navigation. Couleurs et espacements réutilisent les tokens
  existants ; aucune animation n’est ajoutée. Le guide distingue l’activation
  locale du futur partage web.

- **Carnet d’enquête** — Le bouton du sac ouvre un dialogue natif, fermable
  avec Échap. Les rubriques repliables distinguent la chronologie et les faits
  publics des hypothèses personnelles. Le titre reste visible au défilement.
  Le cadre vert et le voile reprennent les tokens du terminal. Sous `48rem`,
  les sélecteurs de rapprochement s’empilent.

## Mouvement & ambiance CRT

Subtil par défaut. Tokens : `--duree-survol` (transitions), `--duree-clignotement`
(curseur), `--crt-lueur` (text-shadow phosphore), `--crt-scanline-*` (lignes de
balayage), `--crt-vignette` (assombrissement des bords).

**Accessibilité (règle dure) :** toute animation (curseur, fade, scanlines animées,
machine à écrire) doit être neutralisée sous `@media (prefers-reduced-motion: reduce)`.
Le rendu sans animation doit rester pleinement lisible et utilisable.

## Maintenir le DS à jour

À chaque évolution du front :
1. Nouveau besoin de couleur/taille/espacement/durée → **ajouter un token** dans
   `tokens.css` (jamais de valeur en dur dans `style.css`).
2. Nouveau composant ou règle d'usage → l'ajouter ici.
3. Garder ce doc et `tokens.css` synchronisés : c'est ce que Claude Design ingère.
