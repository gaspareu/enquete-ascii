# Priorité 4 — Carnet d’enquête

## Arbitrage

Un service de synthèse ajouterait un appel payant et risquerait de transformer une hypothèse en fait. Une seconde copie du journal deviendrait difficile à synchroniser. Le carnet relit donc à chaque ouverture les objets découverts, les paroles affichées, les tours du journal et les pistes déjà fournies par le moteur. Il ne consulte ni scénario privé, ni reçus, ni IA.

Les rapprochements appartiennent au joueur. Deux objets distincts forment une paire annotable sans validation automatique, sans effet sur la progression. Les notes et les paires sont enregistrées dans le navigateur, séparées par enquête et par révision quand elle est fournie. Sur un appareil partagé, elles restent accessibles aux autres utilisateurs de ce navigateur. Un bouton permet de les effacer. Si le stockage échoue, les notes restent disponibles jusqu’à la fermeture de la page.

## Plan

1. Vérifier par des tests DOM la séparation des hypothèses et des déclarations, l’absence d’indices inconnus et l’affichage sûr des textes.
2. Ajouter un dialogue natif ouvrable depuis le sac, navigable au clavier et défilable sur mobile. Les sections repliables évitent de devoir traverser tout le journal pour écrire.
3. Proposer le rapprochement de deux indices connus. Autoriser la correction et la suppression. Isoler les données locales et gérer le redémarrage de partie.
4. Tester les paires inversées, la persistance, la remise à zéro et un navigateur sans stockage. Vérifier le style et les tests de jeu.

## Recette

Démarrer une partie, ouvrir le carnet au clavier, écrire une note et fermer avec Échap. Fouiller une zone puis rapprocher deux objets avec une hypothèse. Comparer les déclarations et la chronologie. Effacer les notes et vérifier que le sac et les découvertes restent intacts. Refaire le parcours à largeur mobile.

Le carnet donne une photographie du journal à l’ouverture. Il faut le rouvrir pour relire une réponse terminée pendant sa consultation. Les pistes restent facultatives et ne génèrent aucun nouvel indice.
