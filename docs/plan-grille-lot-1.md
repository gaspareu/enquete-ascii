# Lot 1 — Format et compatibilité du plan

Voir le [cadrage produit](plan-grille-personnalisable.md). Objectif de livraison : lire un ancien scénario sans le réécrire et représenter un plan rectangulaire incomplet en mémoire et en JSON. La V1 produit ne se confond pas avec schemaVersion 1, le format historique.

## Décisions à challenger avant le code

- Comparer un schéma 2 explicite à une extension facultative du schéma 1. Privilégier un contrat explicite si un ancien lecteur risque de perdre le plan lors d’une sauvegarde. Identifier les consommateurs qui supposent huit directions, y compris les validations de progression et les images.
- Proposer un plan avec colonnes, lignes et une liste de placements {type, reference, x, y}. Origine en haut à gauche, coordonnées entières à partir de zéro. Ne stocker ni cases vides ni copies du contenu. Identifier une entité par son type et sa clé stable. Justifier les bornes techniques séparément des choix d’interface.
- Prévoir un dictionnaire de personnages avec un seul interlocuteur actif. Éviter deux sources de vérité pour le personnage. Conserver les clés directionnelles historiques comme identifiants opaques pour préserver les références existantes.

## Séquence et tests attendus

1. Cartographier lecture, sauvegarde, validation et lancement. Écrire d’abord des tests rouges à partir du scénario Hélène et d’une enquête d’auteur. Vérifier le cas sans identifiant de personnage et choisir un repli déterministe compatible avec le moteur.
2. Isoler la conversion dans une fonction pure. Reconstituer les rangées NO/N/NE, O/personnage/E et SO/S/SE. Conserver objets, actions, hooks, textes, médias et extensions. Prouver déterminisme, absence de mutation et stabilité après une seconde lecture. Refuser les versions inconnues.
3. Définir les invariants structurels du nouveau contrat. Tester un plan de 4 colonnes et 6 lignes avec trous, personnage excentré et zone sans objet. Tester dimensions invalides, coordonnées hors limites, collisions, doublons, type inconnu et références absentes. Distinguer brouillon incomplet et plan complet. Vérifier la stabilité des liens après déplacement et sérialisation JSON.
4. Brancher la lecture au niveau du dépôt avec une frontière explicite pour les consommateurs historiques. Vérifier sur disque qu’une lecture ne modifie aucun octet et qu’une ancienne enquête se lance encore. Ne jamais présenter un plan incompatible comme jouable ni le convertir silencieusement en grille fixe. Documenter les opérations disponibles par version.
5. Mettre à jour FORMAT-ENQUETE.md avec exemple et stratégie de transition. Exécuter tests ciblés, suite complète et couverture. Consigner les arbitrages et les limites pour le lot 2.

## Limites

Le lot 2 adaptera les scènes, les règles de progression et la vue publique aux positions libres. L’atelier et le rendu suivront. Aucun passage, mécanisme de case, partage en ligne ou migration destructive. Le format reste indépendant des sauvegardes joueur.

## Résultat de la revue et de l’implémentation

L’agent dédié a retenu le schéma 2 explicite. Le contrôle allégé des brouillons historiques rendait risquée une extension facultative du schéma 1. Le dépôt expose donc lirePlan en lecture privée et calcule toujours la révision sur la source. Le modèle garde un dictionnaire de personnages, sans recopier la clé dans chaque fiche. La limite technique de 64 cases par axe borne le travail d’affichage futur.

Le [contrat détaillé](FORMAT-ENQUETE.md) décrit les deux formats. Les tests de conversion sont dans [plan-enquete.test.js](../test/plan-enquete.test.js) et ceux du dépôt dans [depot-plan.test.js](../test/depot-plan.test.js). Pour le lot 2, conserver la séparation entre validité structurelle et jouabilité jusqu’à la prise en charge complète des références libres.
