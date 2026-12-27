# Priorité 3 — Donner du relief à l’interrogatoire

## Objectif et arbitrage

À question identique, la manière de répondre doit pouvoir varier selon les échanges précédents. Une stratégie de dialogue ne doit jamais suffire à gagner un indice.

Trois solutions ont été examinées.

- Un second modèle pourrait interpréter l’ironie, au prix d’un appel supplémentaire et de décisions difficiles à rejouer.
- Des jauges persistées exigeraient de modifier le contrat de sauvegarde et de gérer les interruptions de réponse.
- **Choix retenu** — Recalculer une attitude à chaque dialogue depuis la mémoire locale authentifiée, le message courant et les remises d’objets validées. Ce calcul reproductible ne nécessite ni stockage supplémentaire ni appel réseau. Les formulations françaises reconnues restent limitées, notamment pour l’ironie et les citations.

## Plan

1. Tester les variations de confiance, les effets de la pression, l’apaisement, la fatigue et la distinction entre preuve annoncée et objet remis.
2. Isoler ces règles dans une fonction pure côté serveur. Un message compte pour un seul geste verbal. Une accusation directe prime sur une formule polie.
3. Ajouter uniquement des consignes de jeu prédéfinies au dialogue de `/tour`. La projection des connaissances, les événements autorisés et le filtrage des gestes restent inchangés.
4. Vérifier deux dialogues successifs et une tentative d’inventer un historique ou un fait. Contrôler que la mémoire et le flux public ne contiennent aucune consigne interne.

## Règles à vérifier en jouant

- Demander « Où étiez-vous ? » après « Prenez votre temps » puis, dans une nouvelle partie, après « Vous mentez ». Comparer l’ouverture et le rythme des deux réponses.
- Accuser deux fois, puis reconnaître la difficulté de la situation. Le ton s’apaise progressivement. Une série de questions neutres dissipe la tension.
- Signaler une contradiction. Le personnage vérifie ses propres propos avant de rectifier quoi que ce soit. Une affirmation du joueur ne fait jamais foi.
- Montrer un objet par l’action de remise. Le personnage pèse ses mots, sans en déduire le contenu ou la valeur probante de l’objet. Plusieurs objets distincts renforcent cette prudence.
- Prolonger l’échange. Les réponses se raccourcissent à mesure que la fatigue apparaît.

Les effets de conversation durent dans la limite du canal existant (douze messages, éventuellement moins si la mémoire globale est saturée). La remise d’objets s’appuie sur les reçus de la partie. Les consignes influencent le ton généré, sans garantir une réplique particulière. Le portrait reste piloté par la réplique terminée et l’ancienne route de compatibilité conserve son comportement.
