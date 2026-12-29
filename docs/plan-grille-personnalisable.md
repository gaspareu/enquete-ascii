# Plan personnalisable de l’enquête

Cadrage validé, à implémenter. Voir le [format actuel](FORMAT-ENQUETE.md).

## Parcours auteur en V1

1. Dans « Plan de l’enquête », partir du modèle classique 3 × 3 ou choisir le nombre de colonnes et de lignes indépendamment, par exemple 4 × 6.
2. Glisser un **Personnage** ou une **Zone** sur une case libre. Au clic ou au clavier, sélectionner une case puis choisir le composant.
3. Sélectionner la case pour retrouver les champs actuels de nom, description, illustration et contenu. Conserver les réglages de dialogue du personnage et la sélection des objets cachés des zones.
4. Déplacer une case avec son contenu ou échanger deux cases occupées. Empêcher l’écrasement par un nouveau composant. Confirmer toute suppression de contenu et signaler les références affectées.
5. Prévisualiser le plan côté joueur. Les cases inutilisées gardent leur espace sans bordure ni interaction. Toutes les cases occupées restent directement accessibles.

Un seul niveau. Un seul interlocuteur jouable, placé librement. Autoriser les brouillons incomplets. Une zone sans objet reste fouillable et peut servir de décor. Un mécanisme appartient à un objet de la zone. Aucun passage en V1.

Si une réduction de la grille exclut des cases occupées, les surligner et demander de les déplacer ou de les supprimer avant de valider la réduction.

## Ordre de réalisation et critères de recette

1. **Format et compatibilité.** Versionner le format. Stocker les dimensions et uniquement les placements occupés, chacun avec ses coordonnées, son type et la référence stable de son entité. Prévoir une collection de personnages. Adapter les anciennes enquêtes en lecture avec les huit directions et le personnage au centre. Vérifier qu’une enquête existante reste jouable sans réécriture.
2. **Serveur et scènes.** Valider les limites, collisions et références. Dissocier les identifiants de scène des coordonnées. Vérifier que déplacer ou renommer une zone préserve objets, flags, hooks et conversations. Contrôler que la vue publique ne révèle aucun contenu caché.
3. **Atelier.** Remplacer la grille fixe dans editeur/sections-scene.js et les hypothèses liées aux directions dans l’état, les diagnostics et la génération. Tester création, échange, suppression, réduction et réouverture d’un plan 4 × 6 partiellement rempli.
4. **Jeu et aperçu.** Adapter public/game.js et les styles aux dimensions du plan. Tester sur mobile et ordinateur avec un personnage excentré, une zone vide fouillable et des trous dans la grille. Vérifier que l’aperçu reproduit la disposition du jeu.

## Préparer le partage

Séparer la définition de l’enquête, les ressources et la progression de chaque joueur. Prévoir un identifiant d’enquête stable, une version de contenu distincte de la version du format et des chemins de ressources relatifs. Exclure les clés API et la configuration serveur.

Lors d’une prochaine session, distinguer le lien pour jouer, qui garde les secrets sur le serveur, de l’archive pour modifier, qui contient le scénario complet. Prévoir la validation des imports et les métadonnées de présentation.

Évolutions indépendantes après la V1 : plusieurs interlocuteurs actifs, mécanismes d’objets et visibilité conditionnelle. Réexaminer les passages uniquement si plusieurs niveaux deviennent nécessaires.
