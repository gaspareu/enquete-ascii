# Lot 3 — Plan de l’enquête dans l’atelier

Objectif : construire et enregistrer un plan 4 × 6 à trous depuis le navigateur, le rouvrir, le vérifier et le déclarer prêt. Conserver le modèle 3 × 3, les enquêtes existantes, le style terminal et les fiches actuelles. Voir [cadrage](plan-grille-personnalisable.md) et [moteur](plan-grille-lot-2.md).

## Décisions à challenger

- Garder le schéma historique tant que le plan n’est pas modifié. Convertir sans perte au premier changement explicite. Proposer une grille vide et un modèle classique. Éviter les écrasements automatiques, notamment si l’enquête est prête ou ouverte dans un ancien onglet.
- Utiliser un modèle d’édition cohérent avec les formulaires existants. Isoler la sérialisation des données privées du modèle interne du moteur. Préserver les clés indépendamment des noms. Autoriser les brouillons incomplets et un seul personnage placé.
- Comparer suppression complète et retrait avec réserve des entités. Prévenir toute perte de texte, objets ou références, bloquer une réduction qui coupe des cases et expliquer la résolution. Garantir une issue pour publier après retrait.

## Séquence et recette

1. Écrire des tests rouges de transformations pures, de persistance et de validation. Tester des coordonnées asymétriques, les limites, collisions et rechargements, y compris les extensions des anciens fichiers.
2. Adapter le dépôt privé et les routes atelier pour lire, lister, dupliquer, contrôler les images, enregistrer, diagnostiquer et activer les deux formats. Conserver l’authentification, les révisions, la protection de la source Hélène et la séparation brouillon/public. Empêcher la rétrogradation accidentelle.
3. Relier l’état, les formulaires, la sauvegarde automatique, les objets, le graphe, les agents, les diagnostics et la génération aux identifiants de zones libres. Protéger les liens vers objets, actions et hooks.
4. Dans Plan de l’enquête, proposer dimensions, palette Personnage et Zone, dépôt sur case libre, déplacement, échange, retrait et sélection. Offrir une alternative complète au clic et clavier pour le mobile. Montrer les cases à remplir, la sélection et les erreurs. Une zone sans objet est valide. Conserver l’accès au nom, illustration, description et contenu. Garder Hélène en lecture seule.
5. Tester via DOM et HTTP la création, les changements de plan, la réouverture et l’activation. Documenter les choix et la transition. Le lot 4 raccorde l’aperçu et le rendu public. Aucun autre type de case ni passage.
