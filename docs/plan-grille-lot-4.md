# Lot 4 — Rendu joueur et aperçu

Objectif : du bouton Tester de l’atelier au catalogue public, jouer sur le même plan libre sans modifier le comportement du modèle 3 × 3. Voir [lot 3](plan-grille-lot-3.md) et [contrat des formats](FORMAT-ENQUETE.md).

## Décisions à challenger

- Utiliser le plan public filtré du lot 2, conserver une branche de compatibilité pour les scénarios historiques sans plan. Comparer placement CSS explicite des seules cases occupées et rendu dense. Garder les espaces libres, y compris les rangées et colonnes extérieures, sans boutons vides pour le schéma 2.
- Préserver l’identité typée et le nom lisible de chaque destination. Conserver un ordre clavier spatial, une indication de sélection indépendante de la couleur et un nom accessible complet. Limiter le défilement au plan si nécessaire. Vérifier la lisibilité des noms longs sur mobile et la place restante pour le dialogue et l’inventaire.
- Partager le rendu entre aperçu et jeu. Isoler l’aperçu authentifié du catalogue public et garder la vérification des médias et du récit avant tout lancement.

## Séquence et recette

1. Écrire des tests rouges de rendu DOM pour grille 4 × 6 à trous, personnage hors centre, noms longs, clés partagées entre types, navigation et état actif. Tester aussi le plan historique et un plan minimal.
2. Adapter public/scene-dom.js, game.js et les styles. Utiliser les dimensions de la source, préserver les coordonnées, le focus et la position de défilement lors du rafraîchissement. Ne jamais interpréter les libellés comme du HTML. Tester le clic, le clavier et la reprise.
3. Ouvrir le catalogue et /jouer/:id pour les enquêtes prêtes des deux formats. Relier Tester à la même vue pour les brouillons complets en mode éditeur uniquement. Vérifier les routes scénario, tour, images et reprise. Refuser les brouillons publics, fichiers invalides et accès privés sans authentification.
4. Mettre à jour les attentes transitoires des lots précédents, conserver les tests de confidentialité et de révision. Contrôler que le jeu historique démarre toujours. Documenter le parcours final dans le guide et le contrat.
5. Parcourir l’atelier, la sauvegarde, l’aperçu et le jeu publié dans un environnement temporaire. Vérifier sur desktop et mobile les cases extrêmes, la navigation et l’absence de débordement horizontal de la page. Exécuter suite et couverture. Aucun ajout de niveaux, de personnage actif supplémentaire ou de partage.

## Résultat de la revue et de la recette

Le rendu ne crée que les boutons occupés et les trie par ligne puis colonne.
Les pistes CSS explicites conservent les marges vides. Les boutons persistent
pendant la navigation pour garder le focus et le défilement. Le rendu classique
continue d’utiliser les directions. Le jeu et l’aperçu partagent le contrôle de
validité et le rendu, avec ouverture des brouillons complets réservée à l’atelier.

Une première vérification dans Chromium montrait une quatrième colonne
tronquée. La largeur minimale des pistes s’adapte désormais au conteneur.
La recette sur 1 366 et 390 pixels a vérifié la grille 4 × 6, la sélection de
la Verrière et de Camille, le refus public avant activation, l’ouverture
depuis le catalogue après activation et les neuf boutons du scénario Hélène.

Sur une grille 12 × 12, la sélection initiale dans le coin inférieur droit
a été vérifiée dans Chromium. Le déplacement des deux axes du plan rend la
destination visible et laisse le dialogue en place.
