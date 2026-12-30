# À deux

Le carnet de mariage de Rebecca et Laurent : une application pour vos deux téléphones et pour l’ordinateur, à deux devant le même écran. Synchronisée, utilisable sans réseau, et que Claude ou ChatGPT peuvent compléter.

| Document | Pour quoi faire |
| --- | --- |
| [docs/GUIDE.md](docs/GUIDE.md) | Mettre en ligne, inviter, installer l’icône, s’en servir à deux sur l’ordinateur, sauvegarder |
| [docs/ASSISTANTS.md](docs/ASSISTANTS.md) | Relier Claude ou ChatGPT et vérifier la première modification |
| [docs/CONTRAT.md](docs/CONTRAT.md) | Le format d’échange `mariage.v1`, produit depuis le code |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Comment c’est construit, et pourquoi |
| [ETAT.md](ETAT.md) | Ce qui est livré, ce qui a été vérifié, ce qui reste |

## Développer

Il faut Node 22.18 ou plus récent. Docker seulement pour la base locale.

```bash
npm ci
```

Essayer l’app avec un exemple fictif, sans base :

```bash
npm run dev
```

Démarrer une vraie base locale, puis servir l’app reliée à cette base sur http://127.0.0.1:4173 (code du premier accès : `code-local-de-test`) :

```bash
npm run local
```

```bash
npm run build && npm run apercu
```

Tout vérifier. Les essais sur base **effacent la base locale**, jamais celle en ligne :

```bash
npm run test:tout
```

## Où se trouve quoi

- `src/domaine` : les règles (budget, invités, décisions, scénarios). Aucune dépendance à l’écran ni au réseau.
- `src/donnees` : synchronisation, travail sans réseau, sauvegarde, démonstration.
- `src/pages`, `src/ui`, `src/style` : l’interface.
- `serveur` : le serveur MCP et l’API, construits dans `supabase/functions`.
- `supabase/migrations` : tables, politiques d’accès et fonctions de la base.
- `tests` : `unitaires`, `integration` (vraie base locale), `e2e` (navigateur).
