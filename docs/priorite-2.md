# Priorité 2 — Reprendre une partie

## Plan et décision

1. Reproduire la coupure du flux, la recharge et le blocage après 100 reçus. Vérifier la révision, le changement de clé et le refus des données corrompues.
2. Enregistrer en une seule écriture locale le journal affiché, le contexte et la paire reçus/mémoire au premier événement confirmé. Restaurer via une vérification serveur gratuite qui recalcule sac et pistes. Permettre d'effacer la partie.
3. Configurer une clé persistante par environnement. Consolider périodiquement les événements vérifiés dans un point de reprise signé, puis rejouer les mêmes règles.
4. Tester les réexamens conditionnels, le dialogue, les longues parties, la reprise DOM et les régressions.

Une hausse du plafond déplacerait le blocage et grossirait chaque requête. Le point signé conserve l'architecture sans base de données. Le premier geste conserve les droits, le dernier conserve le contexte et les effets devenus accessibles, et chaque nouvelle révélation visible conserve sa position. Le journal de lecture reste local et ne donne aucun droit. La reprise reste limitée au navigateur et à la même version du scénario. Une synchronisation multiappareil demanderait une identité et un stockage privés.

## Recette

Fouiller et ramasser un objet, recharger puis reprendre une conversation. Refaire le test après redémarrage avec la même clé, puis avec une autre clé. Essayer une coupure immédiatement après la trame de progression, une sauvegarde falsifiée et un navigateur sans stockage. Vérifier la remise à zéro avec Recommencer et Rejouer.

## Fonctionnement retenu

La route `/tour` consolide à partir de 32 reçus. Une trame `progression` portant `remplacerRecus: true` remplace la chaîne et son jeton de mémoire en une seule écriture. Le nouveau point signé porte le préfixe `p.` et contient uniquement des événements déjà validés. Le serveur conserve les 512 gestes complets autorisés et indexe séparément les fouilles dans une table signée de 500 zones au maximum. Chaque zone conserve sa première et sa dernière fouille dans l’ordre du récit. Les anciens points sans table restent lisibles. La limite totale reste de 72 000 caractères. Une enquête exceptionnellement volumineuse dépassant ces limites reçoit une erreur explicite sans effacer la sauvegarde. Les anciennes routes de compatibilité conservent leurs limites.

Le stockage local conserve les 500 dernières entrées du journal et une partie par enquête et navigateur. Le dernier onglet qui sauvegarde l'emporte. Les échanges ne sont pas chiffrés sur l'appareil. Une panne réseau pendant la vérification propose de réessayer et bloque toute écriture de remplacement. Le modèle ne reçoit aucun texte provenant du journal restauré.
