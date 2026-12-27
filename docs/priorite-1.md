# Priorité 1 — Répondre aux questions sur les objets

## Décision

Le joueur qui date un rendez-vous ne devrait pas lire une description de la couverture de l’agenda. Une seconde génération IA par examen ajouterait de la latence et pourrait inventer des preuves. La rotation seule varie les détails sans tenir compte de la question. Nous conservons l’agent pour choisir l’objet et l’angle, puis sélectionnons côté serveur une phrase écrite par l’auteur selon les mots de la demande.

## Plan de réalisation (T-11)

1. Reproduire une datation de l’agenda avant révélation, une demande sur une partie précise de l’objet et un examen répété. Couvrir les scénarios historique et JSON.
2. N’utiliser que le texte déjà autorisé par le moteur, les détails d’ambiance et les limites de l’objet. Favoriser le détail nommé, puis les mots communs. Pour une date, une cause ou une identité sans détail pertinent, donner la limite sans ajouter de décoration. Conserver la rotation lors d’un examen libre.
3. Compléter les limites éditoriales d’Hélène. Elles sont lisibles dès le premier examen autorisé et doivent donc rester valables avant et après toute révélation.
4. Brancher la sélection sur le message validé de /tour. Préserver le contrat historique de /interagir, qui reçoit seulement un angle et continue à varier ses détails. Dans la projection, utiliser le fait vérifié par les reçus. Seule la mémoire authentifiée connaît la formulation effectivement montrée.
5. Vérifier la confidentialité de l’aperçu, les tests HTTP, la couverture et le diff.

## Limites

Le rapprochement lexical ne comprend pas tous les synonymes. Une réponse courte à une clarification hérite de l’angle interprété par l’agent. Un auteur peut enrichir les observations et limites sans changer la progression. Aucun texte du joueur n’est recopié dans la narration.
