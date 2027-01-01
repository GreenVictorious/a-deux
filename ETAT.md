# État du projet

Mis à jour le 30 décembre 2026.

**En une phrase** : l’application est développée et vérifiée sur une vraie base locale, dans un navigateur. Elle est en ligne depuis le 30 décembre 2026 : https://greenvictorious.github.io/a-deux/. Vos deux accès sont ouverts.

## Livré

| Étape du cahier | Contenu |
| --- | --- |
| Parcours essentiel | Deux accès, première ouverture, Aujourd’hui, ajout en un geste, prestataires, invités, budget, synchronisation, travail sans réseau, serveur pour assistants |
| Quotidien à deux | Avis et accords, conflits expliqués, tâches et rappels, devis, échéances, documents, rendez-vous de la semaine, historique annulable |
| Choix | Recherche, comparaison à périmètre égal, scénarios, planches de style, épingles Pinterest et vote secret, menus, plan de table, jour J |
| Ordinateur | Deux connexions sur le même écran et avis côte à côte, vues d’ensemble des invités, prestataires et tâches, séance « À décider », recherche au clavier, glisser-déposer, fichiers déposés ou collés |
| Direction artistique | Mariage princier à Noël : couverture de velours sapin, papier neige, filets d’or, monogramme, guirlande et bougies, cachet de cire ; même habillage pour les PDF et l’icône ; planche « Noël princier » proposée dans Notre style |
| Sauvegarde | Un bouton pour une copie complète, relue avant d’être annoncée ; rappel sur l’accueil après trente jours, commun aux deux comptes ; copie automatique dans un dossier choisi, sur ordinateur avec Chrome ou Edge |
| Mise en service | Import, exports PDF et CSV, sauvegarde et restauration, publication automatisée, guides |

## Vérifié pour de vrai, dans l’environnement de développement

Base PostgreSQL, comptes, fichiers, temps réel et OAuth de Supabase en local ; navigateur Chromium.

| Suite | Résultat | Ce qu’elle prouve |
| --- | --- | --- |
| Types et compilation | sans erreur | |
| Unitaires | 64 sur 64 | calculs du budget, invités par moment, accords, conflits, les neuf situations du cahier, sauvegarde à l’identique, stockage du téléphone plein, chaque avis envoyé par le bon compte, recherche dans le carnet |
| Intégration | 45 sur 45 | droits, tiers refusé, écritures simultanées, annulation, vote secret, assistants par OAuth et MCP, accès coupé, recherche, plafond gratuit de fichiers |
| Deux téléphones côte à côte | 12 sur 12 | invitation, temps réel, hors réseau même avec une connexion périmée, conflit, visite avec trois photos, devis jusqu’à la signature, menu et table sur le même invité, révélation, import sans doublon, assistant relié puis coupé |
| À deux sur le même ordinateur | 14 sur 14 | deux vrais comptes, auteur de chaque avis relu dans la base, passage du clavier, vote secret, hors réseau, départ de l’un puis des deux, accès créé sur place, grille des invités, tâches glissées, rappel et copie de secours, copie automatique dans un dossier, avis changé sur un autre appareil, devis déposé |
| Fichiers | 4 sur 4 | version des témoins sans budget ni notes privées, planche, traiteur, placement, archive et restauration |
| 25 écrans, en 360, 390 et 412 px, puis 1280, 1440 et 1920 px | 12 sur 12 | aucun débordement, boutons nommés et assez grands, aucune erreur |

**Habillage** : contrastes contrôlés sur 23 écrans en deux tailles, aucun défaut sur le papier ; sur le velours, calculés au point le plus clair, 4,7 au moins. Défilement à 60 images par seconde avec un processeur ralenti quatre fois.

**Pinterest, pour de vrai** : lien court, lien long, tableau et épingle disparue, lus chez Pinterest par le code du serveur.

Aussi vérifiés : cohabitation avec d’autres sites sur la même adresse GitHub Pages, installation proposée par le navigateur, ouverture sans réseau, site servi dans un sous-dossier comme sur GitHub Pages, page d’autorisation des assistants.

## Vérifié en ligne, le 30 décembre 2026

- Formule Supabase Free contrôlée avant tout envoi ; base, réglages et fonctions installés sur le vrai projet.
- L’API répond, la base ne montre rien sans connexion, l’inscription publique est fermée, les assistants trouvent où se connecter, le serveur MCP refuse qui n’a pas de jeton.
- Le site s’ouvre sans erreur dans Chromium, en taille ordinateur et téléphone, jusqu’à l’écran du premier accès.
- Les deux accès ont été créés, d’après Laurent.
- **ChatGPT relié pour de vrai** par Laurent, sur ordinateur (« Plugins », « Add custom MCP server ») : une tâche demandée en conversation est arrivée dans le carnet.
- **Claude relié pour de vrai** par Laurent : la vue d’ensemble et la recherche répondent depuis une conversation Claude. Une tâche ajoutée à la demande de Laurent a été enregistrée, puis relue dans le carnet.
- **Synchronisation entre les deux comptes** : la tâche ajoutée par ChatGPT est arrivée chez Laurent puis chez Rebecca, d’après Laurent.
- **Icône installée** sur les deux téléphones et **mot de passe de Rebecca changé par un lien de secours**, d’après Laurent.
- **Pinterest répond au serveur en ligne**, vérifié à chaque publication.
- **Correctif du 30 décembre** : la base refusait toute fiche portant un lien (site d’un prestataire, source, démarche officielle). Trouvé en ajoutant les épingles, corrigé et mis en ligne le jour même. Un essai envoie désormais chaque champ de chaque fiche, et toutes les étapes proposées, à une vraie base.
- Pas encore confirmés en ligne : les fichiers et photos, le travail sans réseau sur un vrai téléphone, le partage depuis l’application Pinterest. Premier retour traité : une tâche cherchée dans « À classer » n’y était pas, car elle va dans Tâches. Le carnet annonce maintenant ce que l’autre ajoute, où que l’on soit.

- **Correctif du 1er janvier** : un avis ou un accord changé depuis un autre appareil pouvait rester affiché avec son ancienne valeur. La base, elle, était juste. Trouvé en vérifiant la sauvegarde, corrigé ; un essai le surveille, et les appareils déjà touchés se remettent à jour seuls à l’ouverture.

## Seulement simulé

- **Android et iPhone** : tailles d’écran et toucher simulés par Chromium. Sur les vrais téléphones, l’installation et la connexion marchent, d’après Laurent ; le reste n’y a pas été contrôlé un à un.
- **Ordinateur** : Chromium, en trois tailles d’écran. Aucun essai dans Safari, Firefox ou Edge.
- **Copie automatique** : essayée avec un vrai dossier du navigateur, sans la fenêtre de choix du système.
- **Partage depuis l’application Pinterest (Android)** : l’arrivée du partage est essayée dans Chromium, pas avec l’application. Il faut que l’icône du carnet soit installée.
- **Recherche web** : fournisseur simulé, sans clé.
- **Cloudflare Pages** : voie de secours, jamais essayée pour de vrai.

## À connecter, avec vos comptes

1. ~~GitHub Pages, projet Supabase gratuit, quatre secrets~~ : fait.
2. ~~Vos deux accès et la synchronisation~~ : fait. ~~L’icône sur chaque téléphone~~ : fait.
3. ~~ChatGPT de Laurent~~ : fait. ~~Claude de Laurent~~ : fait. Ceux de Rebecca, si vous le souhaitez.

**Règle du projet : 0 €.** Aucune carte bancaire, aucune formule payante. L’app refuse les fichiers au-delà de 900 Mo et la mise en ligne s’arrête si Supabase n’est pas gratuit. Détail dans [docs/GUIDE.md](docs/GUIDE.md).

## Limites connues

- Pas de notifications sur le téléphone : les rappels sont dans Aujourd’hui et dans le calendrier exporté.
- La copie automatique se fait à l’ouverture du carnet, sur un ordinateur avec Chrome ou Edge. Au téléphone, c’est un geste mensuel, avec un rappel.
- ChatGPT : l’accès direct dépend de l’abonnement et s’installe sur ordinateur. Le copier-coller vérifié marche avec tous les comptes.
- Pièces, délais et créneaux du dossier de mariage : à confirmer avec votre mairie. L’app renvoie vers [service-public](https://www.service-public.gouv.fr/particuliers/vosdroits/F930) et n’invente aucune date.

## Prochaine action

Suivre [docs/GUIDE.md](docs/GUIDE.md), étape 6 : l’icône sur chaque appareil. Puis une première copie, dans Plus, Sauvegarde.

Pour reprendre dans Claude Code, avec le dépôt ouvert :

> Lis ETAT.md et docs/GUIDE.md. L’app est en ligne. Aide-moi à finir à partir de la première étape qui n’est pas faite. Ne me demande aucun secret dans la conversation.
