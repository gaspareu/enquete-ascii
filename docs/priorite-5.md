# Priorité 5 — Écrire une enquête sans saisir de codes

## Arbitrage

Un second éditeur spécialisé créerait deux formats incompatibles. Les cases à cocher du parcours guidé écrivent dans les listes de faits existantes. Les noms des objets et les actions servent de libellés. Les réglages avancés restent accessibles et les références orphelines sont signalées. L’auteur peut créer un objet et une révélation sans choisir leurs identifiants.

Une exportation autonome du scénario livrerait au joueur les révélations et le barème privés. Seule l’adresse locale d’une enquête prête est proposée. Elle fonctionne sur cette machine tant que le serveur tourne. L’hébergement et le partage public révocable nécessitent les contrôles W-02 à W-12. L’atelier reste limité à localhost.

## Plan

1. Tester les créations par nom, la sélection de plusieurs indices, les références manquantes et l’aperçu du personnage.
2. Ajouter les contrôles visuels aux préconditions, dialogues, pistes et preuves. Générer les identifiants en conservant les réglages existants.
3. Enregistrer les brouillons après une pause de saisie. Préserver le focus et les modifications pendant une requête. En cas de panne ou conflit, garder les saisies, prévenir avant fermeture et proposer une reprise manuelle.
4. Sérialiser les écritures et activations par enquête dans le dépôt local. Comparer la révision transmise par l’atelier avant chaque écriture. L’API accepte les anciens appels sans révision. La protection entre onglets suppose un seul processus de l’atelier.
5. Afficher le lien de jeu après activation et vérifier la confidentialité, l’accessibilité et la compatibilité des brouillons.

## Recette

Dupliquer le modèle, ajouter une « Clé dorée », puis choisir son examen dans Progression et cocher la condition dans Dialogue. Attendre « Enregistré », rouvrir le projet et vérifier la sélection. Ouvrir deux onglets puis écrire successivement dans les deux. Le second signale le conflit. Copier ses changements avant de rouvrir la version à jour. Pour une enquête prête, l’enregistrement manuel reste requis pour la repasser en brouillon.
