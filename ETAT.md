# État du projet

Mis à jour le 29 décembre 2026.

**En une phrase** : l’application est développée et vérifiée sur une vraie base locale, dans un navigateur. Elle n’est pas encore en ligne : cela demande vos comptes.

## Livré

| Étape du cahier | Contenu |
| --- | --- |
| Parcours essentiel | Deux accès, première ouverture, Aujourd’hui, ajout en un geste, prestataires, invités, budget, synchronisation, travail sans réseau, serveur pour assistants |
| Quotidien à deux | Avis et accords, conflits expliqués, tâches et rappels, devis, échéances, documents, rendez-vous de la semaine, historique annulable |
| Choix | Recherche, comparaison à périmètre égal, scénarios, planches de style et vote secret, menus, plan de table, jour J |
| Mise en service | Import, exports PDF et CSV, sauvegarde et restauration, publication automatisée, guides |

## Vérifié pour de vrai, dans l’environnement de développement

Base PostgreSQL, comptes, fichiers, temps réel et OAuth de Supabase en local ; navigateur Chromium.

| Suite | Résultat | Ce qu’elle prouve |
| --- | --- | --- |
| Types et compilation | sans erreur | |
| Unitaires | 49 sur 49 | calculs du budget, invités par moment, accords, conflits, les neuf situations du cahier, sauvegarde à l’identique, stockage du téléphone plein |
| Intégration | 36 sur 36 | droits, tiers refusé, écritures simultanées, annulation, vote secret, assistants par OAuth et MCP, accès coupé, recherche, plafond gratuit de fichiers |
| Deux téléphones côte à côte | 11 sur 11 | invitation, temps réel, hors réseau, conflit, visite avec trois photos, devis jusqu’à la signature, menu et table sur le même invité, révélation, import sans doublon, assistant relié puis coupé |
| Fichiers | 4 sur 4 | version des témoins sans budget ni notes privées, planche, traiteur, placement, archive et restauration |
| 23 écrans, en 360, 390 et 412 px et sur ordinateur | 8 sur 8 | aucun débordement, boutons nommés et assez grands, aucune erreur |

Aussi vérifiés : cohabitation avec d’autres sites sur la même adresse GitHub Pages, installation proposée par le navigateur, ouverture sans réseau, site servi dans un sous-dossier comme sur GitHub Pages, page d’autorisation des assistants.

## Seulement simulé

- **Android et iPhone** : tailles d’écran et toucher simulés par Chromium. Aucun essai sur un vrai téléphone, ni dans Safari.
- **Assistant** : un client de test suit le même protocole que Claude. Ni Claude ni ChatGPT n’ont été reliés.
- **Recherche web** : fournisseur simulé, sans clé.
- **Publication** : fichiers GitHub contrôlés, étapes affichées sans envoi, Cloudflare et contrôle de la formule gratuite simulés. Aucune mise en ligne réelle.

## À connecter, avec vos comptes

1. GitHub : [dépôt public](https://github.com/GreenVictorious/a-deux) créé et rempli. Reste à choisir « GitHub Actions » dans Settings, Pages.
2. Supabase : un projet gratuit et quatre secrets.
3. Claude ou ChatGPT, une fois l’app en ligne.

**Règle du projet : 0 €.** Aucune carte bancaire, aucune formule payante. L’app refuse les fichiers au-delà de 900 Mo et la mise en ligne s’arrête si Supabase n’est pas gratuit. Détail dans [docs/GUIDE.md](docs/GUIDE.md).

## Limites connues

- Pas de notifications sur le téléphone : les rappels sont dans Aujourd’hui et dans le calendrier exporté.
- La sauvegarde complète est un geste mensuel à faire, pas une automatisation.
- ChatGPT : l’accès direct dépend de l’abonnement. Le copier-coller vérifié est la voie sûre.
- Pièces, délais et créneaux du dossier de mariage : à confirmer avec votre mairie. L’app renvoie vers [service-public](https://www.service-public.gouv.fr/particuliers/vosdroits/F930) et n’invente aucune date.

## Prochaine action

Suivre [docs/GUIDE.md](docs/GUIDE.md), étapes 1 à 4.

Pour reprendre dans Claude Code, avec le dépôt ouvert :

> Lis ETAT.md et docs/GUIDE.md. Aide-moi à finir la mise en ligne à partir de la première étape qui n’est pas faite, puis vérifie la première modification depuis Claude. Ne me demande aucun secret dans la conversation.
