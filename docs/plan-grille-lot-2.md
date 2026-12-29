# Lot 2 — Moteur, scènes et projection publique

Ce lot prolonge le [lot 1](plan-grille-lot-1.md) et le [cadrage](plan-grille-personnalisable.md). Objectif de recette : une enquête au format 2 sur une grille 4 × 6 partiellement remplie fonctionne via l’API du jeu. Le rendu navigateur reste au lot 4, les écritures de l’atelier au lot 3.

## Arbitrages à challenger

- Comparer une adaptation unique au chargement du scénario à la modification de chaque consommateur. Préférer une vue interne avec le personnage actif extrait de sa clé et les zones indexées par référence. Ne pas réécrire la source ni présenter un schéma 2 comme une enquête historique.
- Garder les validations des deux formats distinctes pour le plan, partagées pour le récit. Ne pas relâcher les règles historiques. Séparer lecture de jeu et accès de l’atelier. Décider comment éviter qu’un joueur soit dirigé vers un écran incompatible avant le lot 4.
- L’identité d’une scène dépend du type et de la référence. Déplacer une case ne change ni les clés d’événements ni les destinataires des hooks et mémoires. Les reçus et mémoires restent liés à la révision. Ne pas accepter les jetons d’une autre révision pour simuler la continuité d’une partie.

## Étapes vérifiables

1. **Tests rouges.** Construire une enquête complète à partir d’un exemple existant, avec personnage excentré, zone bureau contenant un objet et zone vide fouillable. Utiliser un dossier temporaire et un client simulé. Distinguer les attentes du lot 1 qui changent pour le jeu des protections à conserver pour les brouillons et l’atelier.
2. **Contrat moteur.** Vérifier les dimensions, collisions, références et exhaustivité via le lot 1. Contrôler les métadonnées, le contenu de toutes les zones, portraits, illustrations, objets, actions, conditions, hooks et accessibilité des événements. Remplacer les boucles sur huit directions dans le calcul de progression par les clés pertinentes. Refuser les références orphelines. Tester une zone aux coordonnées différentes avec les mêmes références.
3. **Dépôt et HTTP.** Préserver les contrôles de publication, révision, images et taille. Charger le schéma 2 prêt et valide pour les routes de jeu. Refuser les brouillons, sources invalides et fichiers manquants. Garder les sauvegardes, duplications et activations historiques protégées. Ne pas exposer le JSON privé au navigateur.
4. **Scènes et progression.** Vérifier navigation, fouille, examen après découverte, déclenchement de flag et hook, mémoire locale et reprise. Couvrir un identifiant libre, une destination inexistante, la séparation entre deux scènes et un déplacement sans changement d’identité. Contrôler les chemins qui interprètent une clé comme direction géographique.
5. **Projection.** Exposer uniquement les dimensions et placements publics nécessaires, par sélection explicite des propriétés. Vérifier l’absence des objets cachés, solutions, instructions privées et champs supplémentaires imbriqués. Garder le contrat des clients historiques.
6. **Livraison.** Documenter les interfaces, arbitrages, limites et transition vers les lots 3 et 4. Contrôler les tests ciblés, la suite complète, les seuils de couverture et le diff. Aucun ajout de passage, multi-personnage actif, interface de placement ou partage dans ce lot.

## Résultat de la revue et de l’implémentation

Le dépôt distingue la source destinée à l’atelier et la lecture du jeu.
L’adaptation unique du personnage évite d’ajouter une sélection de personnage
aux routes, à la validation du récit et à chaque agent. Le contrôle du plan
reste propre au format. La validation narrative parcourt toutes les zones
du scénario, dans la limite existante de 500 entrées par dictionnaire.

Les scènes avaient déjà des clés typées. La projection locale vérifie aussi
le type avant de rattacher les objets à une zone, car le personnage peut
porter la même clé. Les agents reçoivent les coordonnées publiques pour
situer les destinations. La fouille d’un décor vide produit un reçu et
affiche sa description.

La recette [moteur-plan.test.js](../test/moteur-plan.test.js) utilise une
enquête temporaire et un client simulé. Le [contrat des interfaces](FORMAT-ENQUETE.md)
précise les restrictions des catalogues, du rendu et de l’atelier ainsi que
les règles de reprise après changement de révision.
