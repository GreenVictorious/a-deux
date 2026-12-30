# Comment c’est construit

```
Téléphones, ordinateur (app web)          Claude, ChatGPT
  carnet et file d’envoi sur l’appareil      │ OAuth 2.1, jeton propre à chaque assistant
        │ connexion, temps réel              ▼
        ▼                            Fonctions mcp et api
   Supabase : comptes, fichiers privés, PostgreSQL et ses politiques d’accès
```

**Une seule règle pour tous.** `src/domaine/schema.ts` décrit les fiches et leurs champs. La base, l’import, le serveur MCP et l’API en découlent. Aucune table ne s’écrit directement : tout passe par des fonctions de la base qui vérifient les droits, la version et les liens, et tiennent l’historique.

**Écrire à deux.** Chaque modification ne porte que sur les champs changés. Deux champs différents d’une même fiche se fusionnent ; le même champ modifié des deux côtés devient « à régler », avec les deux valeurs. Chaque envoi porte une clé : rejoué, il ne crée pas de doublon.

**Sans réseau.** L’app s’ouvre depuis l’appareil, même des jours après la dernière connexion, les saisies attendent dans une file et partent dans l’ordre. Un accord donné sur un prix qui a changé entre-temps est refusé.

**Les avis.** Deux personnes, deux votes, jamais l’un pour l’autre. Un vote secret reste dans la base : l’appareil de l’autre apprend seulement qu’il existe.

**À deux devant le même ordinateur.** Deux connexions ouvertes côte à côte, une par compte. Chaque geste dit de qui il vient et ne part que par la connexion de cette personne. Si elle manque, le geste attend, puis se signale : il ne part jamais au nom de l’autre. La base vérifie de son côté l’auteur de chaque avis. Un vote secret n’affiche que la personne au clavier.

**Deux mises en page.** Sous 1000 px, une colonne et la navigation sous le pouce. Au-delà, des vues d’ensemble en pleine largeur, puis la liste et la fiche côte à côte dès qu’on en ouvre une. Mêmes données, mêmes adresses.

**Les assistants.** Un jeton d’assistant est refusé par toutes les tables. Il n’ouvre que quatre fonctions dédiées, limitées à ses champs, et seulement tant que l’accès n’est pas coupé dans l’app.

**Les choix.**

- Supabase plutôt que Firebase : politiques d’accès lisibles, export standard, et un serveur OAuth intégré pour les assistants.
- App web plutôt que magasins d’applications : gratuite, à jour toute seule, installable sur Android et iPhone.
- Pas d’IA facturée dans l’app : vos abonnements suffisent.

**Dépendances.** Les versions sont figées dans `package-lock.json`. Rien n’oblige à les mettre à jour avant le mariage.
