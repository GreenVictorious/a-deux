# Guide de mise en service

Comptez vingt minutes, une seule fois. Deux comptes gratuits, GitHub et Supabase, **aucune carte bancaire**. Tout se fait dans le navigateur, même au téléphone.

Ce dépôt est public : son code se lit, pas votre carnet. Vos données vivent dans Supabase, derrière vos deux comptes. N’écrivez jamais de mot de passe, d’adresse ou de nom d’invité dans un fichier du dépôt.

## 1. Le site, sur GitHub

Dans [Settings, Pages](https://github.com/GreenVictorious/a-deux/settings/pages), sous « Build and deployment », choisissez **GitHub Actions** comme source. Rien d’autre.

L’adresse sera https://greenvictorious.github.io/a-deux/

## 2. La base, sur Supabase

1. Sur [supabase.com/dashboard](https://supabase.com/dashboard), créez une organisation **Free**, puis un projet. Région : Paris ou Francfort. Copiez le mot de passe de base proposé.
2. Copiez la **référence du projet** : [Project Settings, General](https://supabase.com/dashboard/project/_/settings/general), « Project ID ».
3. Dans [Access Tokens](https://supabase.com/dashboard/account/tokens), touchez « Generate new token » et réglez :
   - **Name** : `a-deux` ; **Expires in** : 90 days.
   - **Resource access** : **Organization**, puis votre organisation. Le choix « Project », proposé d’office, ne suffit pas : la mise en ligne vérifie d’abord que l’organisation est gratuite.
   - **Permissions** : **Full access**. Le jeton reste limité à cette organisation, qui ne doit contenir que le carnet.

   Puis « Review access », « Create token ». Le jeton ne s’affiche qu’une fois. À son expiration, le carnet continue de fonctionner ; seule une nouvelle mise en ligne demandera un nouveau jeton.

## 3. Relier les deux

Dans [Settings, Secrets and variables, Actions](https://github.com/GreenVictorious/a-deux/settings/secrets/actions), « New repository secret », quatre fois. Le nom va dans « Name », la valeur dans « Secret », puis « Add secret » :

| Nom | Valeur |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | le jeton Supabase |
| `SUPABASE_PROJECT_REF` | la référence du projet |
| `SUPABASE_DB_PASSWORD` | le mot de passe de la base |
| `CODE_INSTALLATION` | un code à vous, douze caractères au moins, difficile à deviner : lettres sans accent, chiffres et tirets |

GitHub les chiffre et ne les montre plus, même à vous. Ils ne vont jamais dans une conversation ni dans le code.

## 4. Mettre en ligne

Dans [Actions, « Mettre en ligne »](https://github.com/GreenVictorious/a-deux/actions/workflows/mettre-en-ligne.yml), touchez « Run workflow ». Quelques minutes plus tard, l’adresse fonctionne. L’étape « Base, connexion et fonctions » se termine par cinq contrôles, dont « sans connexion, la base ne montre rien ».

Tout le monde peut ouvrir l’adresse et voir l’écran de connexion ou la démonstration. Personne ne peut créer de compte sans votre lien. Ouvrez votre accès tout de suite après la mise en ligne.

## 5. Le premier accès, puis Rebecca

1. Ouvrez l’adresse, touchez « J’ai un code », entrez la phrase de `CODE_INSTALLATION`, choisissez **Laurent**, une adresse et un mot de passe. Ce code ne sert qu’une fois.
2. Répondez aux quelques questions, ou touchez « Plus tard ».
3. Plus, Réglages, **Inviter Rebecca**, « Envoyer ». Le lien vaut sept jours et une seule utilisation.
4. Rebecca l’ouvre, choisit son adresse et son mot de passe : elle arrive sur le même carnet.
   Si vous êtes ensemble devant l’ordinateur, pas besoin de lien : en bas à gauche, « Rebecca est là ? », et elle crée son accès sur place.
5. Pour vérifier : que l’un ajoute une tâche avec le bouton rond. Chez l’autre, un mot l’annonce en bas de l’écran, sans recharger ; elle est dans Aujourd’hui et dans Tâches. Une note rapide, elle, arrive dans « À classer ».

## 6. L’icône sur chaque appareil

- **Android, Chrome** : Plus, Réglages, « Installer l’application ». Ou menu ⋮, « Installer l’application ».
- **iPhone, Safari** : bouton Partager, « Sur l’écran d’accueil ». Ouvrez ensuite l’icône et connectez-vous une fois.
- **Ordinateur, Chrome ou Edge** : l’icône d’installation, à droite de la barre d’adresse. Le carnet s’ouvre dans sa propre fenêtre.
- **Mac, Safari** : Fichier, « Ajouter au Dock ».

## 7. À deux devant l’ordinateur

En bas à gauche, deux places. L’un est connecté ; l’autre touche son prénom et tape **son** mot de passe, une seule fois.

- **Vos avis côte à côte.** Chacun répond sur sa ligne. Sa réponse part avec son propre compte, jamais avec celui de l’autre.
- **Qui tient le clavier ?** Ce qui s’ajoute ou se modifie porte son nom. Touchez l’autre prénom pour passer le clavier.
- **Votes en secret.** L’écran ne montre que la personne au clavier, puis propose « Au tour de ».
- **En partant**, surtout sur un ordinateur prêté : touchez le prénom qui tient le clavier, puis « Rebecca s’en va » ou « Laurent s’en va ». Son compte et son carnet quittent l’appareil. « Se déconnecter » fait partir les deux.

À la souris, glissez une tâche vers la personne qui s’en charge, un prénom vers une table, un devis sur la fiche d’un prestataire. Au clavier : `Ctrl K` pour trouver, `N` pour ajouter, `Échap` pour fermer.

En vadrouille, le téléphone suffit : le carnet s’ouvre sans réseau, vos ajouts attendent et partent au retour de la connexion.

## 8. L’assistant

Suivez [ASSISTANTS.md](ASSISTANTS.md).

## Au quotidien

- **Sauvegarder** : Plus, Sauvegarde, « Sauvegarder maintenant ». Un seul fichier contient tout le carnet, des tableaux CSV, les photos et les documents. Rangez-le dans un endroit privé. Au bout de trente jours sans copie, l’accueil le rappelle ; une copie faite par l’un compte pour les deux.
- **Sauvegarde toute seule**, sur un ordinateur avec Chrome ou Edge : même page, « Choisir un dossier ». Créez par exemple « À deux » dans Documents. Le carnet y range ensuite une copie chaque semaine, quand vous l’ouvrez, et garde les quatre dernières. Au-delà de 200 Mo de fichiers, c’est une fois par mois. Dans un dossier synchronisé avec votre espace en ligne, la copie est à l’abri sans rien faire.
- **Restaurer** : même page, « Restaurer ». L’app montre d’abord ce qui va changer. Vous pouvez ne remettre que ce qui manque, ou revenir à l’état sauvegardé.
- **Mot de passe oublié** : depuis l’appareil de l’autre, Réglages, « Lien de secours ».
- **Téléphone perdu** : créez un « Lien de secours » depuis l’autre téléphone et choisissez un nouveau mot de passe. Le téléphone perdu est déconnecté en une heure au plus. Ce qu’il avait déjà gardé pour marcher sans réseau y reste, derrière son écran verrouillé : effacez-le aussi à distance avec Google ou Apple.
- **Mettre à jour** : chaque envoi sur `main` vérifie, met la base à niveau et publie. L’app propose alors la nouvelle version.

### Vos couleurs

Le carnet est habillé pour un mariage princier à Noël. Dans Plus, Réglages, « Couleurs », chacun choisit son encre, et vous choisissez l’accent des liens. La planche « Noël princier » s’ajoute depuis Notre style.

L’icône a changé. Si elle était déjà installée, retirez-la puis réinstallez-la (étape 6).

### Vos épingles Pinterest

- **Au téléphone** : dans Pinterest, « Partager », « Copier le lien », puis « + » dans le carnet et collez. Sur Android, une fois l’icône installée, « À deux » apparaît aussi dans la liste de partage.
- **À l’ordinateur** : ouvrez une planche (Notre style), puis « Pinterest ». Plusieurs liens à la fois si vous voulez. Ou glissez une épingle depuis un autre onglet.
- **Par un assistant** : « Ajoute cette épingle à la planche … », avec le lien.

Le carnet garde le lien et ce que vous en écrivez. L’image vient de Pinterest à chaque ouverture : c’est sa règle. Elle ne prend donc aucune place, mais ne s’affiche pas hors réseau, et disparaît si son auteur la retire. Une épingle d’un tableau secret ne s’affiche pas. Pour garder ou imprimer une image, enregistrez-la depuis Pinterest, puis ajoutez-la en photo.

## Rester à 0 €

Trois réflexes suffisent :

1. **N’enregistrez aucune carte bancaire**, dans aucun des deux comptes. Si l’on vous en demande une, arrêtez-vous : ce n’est pas la bonne formule.
2. Dans Supabase, choisissez l’organisation **Free**, réservée à ce carnet. La limite de fichiers se compte pour toute l’organisation.
3. Laissez le dépôt public. Privé, GitHub Pages devient payant ; il faudrait alors passer par Cloudflare (plus bas).

| Service | Formule | Coût | Quand la limite est atteinte |
| --- | --- | --- | --- |
| [Supabase](https://supabase.com/pricing) | Free : 500 Mo de données, 1 Go de fichiers, 5 Go de trafic par mois, deux projets | 0 € | Délai de grâce, puis [le service est suspendu](https://supabase.com/docs/guides/platform/billing-faq), sans facture ni perte de données |
| [GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions), dépôt public | Free | 0 € | Automatisations gratuites. [Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) : 100 Go de trafic par mois, très au-delà de deux personnes |
| Recherche web Tavily | **Inutile pour démarrer** | 0 € | Sans clé, l’app prépare la recherche à ouvrir dans votre navigateur |
| Claude ou ChatGPT | Votre abonnement actuel | inchangé | L’app n’appelle aucune IA |

Relu dans la documentation officielle le 29 décembre 2026. Les formules peuvent changer : regardez-les en créant les comptes.

Ce que l’app fait d’elle-même pour rester gratuite :

- Les photos sont réduites avant l’envoi, soit en général moins de 1 Mo chacune.
- À 900 Mo de fichiers, la base refuse les nouveaux et laisse les autres intacts. Plus, Réglages, « Place » montre où vous en êtes et efface les fichiers déjà retirés.
- La mise en ligne s’arrête si votre organisation Supabase n’est pas gratuite, ou si elle ne peut pas le vérifier.
- La recherche web, si vous l’activez, s’arrête à 200 par mois.

Un projet Supabase gratuit s’endort après une semaine sans activité. « Garder la base éveillée » lui rend visite deux fois par jour. Supabase ne le garantit pas : si le projet s’endort quand même, « Restore project » le réveille sans rien perdre.

## Si quelque chose bloque

| Ce que vous voyez | Quoi faire |
| --- | --- |
| « Il manque : … » dans GitHub | Le secret nommé est absent ou mal orthographié |
| « Dernier réglage avant la mise en ligne » | L’étape 1 n’est pas faite : Settings, Pages, « GitHub Actions » |
| « les assistants trouvent où se connecter » échoue | Supabase, Authentication, OAuth Server : activez-le, autorisez l’enregistrement dynamique, chemin `/oauth/consent/`. Puis relancez |
| « à régler », en haut de l’app | Vous avez modifié la même chose tous les deux. Touchez-le pour choisir |
| « Plus de place gratuite » | Retirez des fichiers, puis Plus, Réglages, « Place », « Libérer » |
| « Laissez ouvert » | Le téléphone n’a plus de place. Gardez l’app ouverte jusqu’à « Enregistré » |
| Le projet Supabase est en pause | Tableau de bord Supabase, « Restore project » |

Relancer la mise en ligne est toujours sans risque : elle reprend là où elle s’était arrêtée.

Depuis un ordinateur, sans GitHub Actions : copiez `.env.example` en `.env.deploiement`, remplissez-le, puis :

```bash
npm run fonctions && npm run deployer
```

## Plus tard, si vous voulez un dépôt privé

GitHub Pages demande alors un abonnement. [Cloudflare Pages](https://developers.cloudflare.com/pages/functions/pricing/) reste gratuit : créez-y un compte, puis un jeton avec la seule permission « Account, Cloudflare Pages, Edit ». Ajoutez les secrets `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` avant de rendre le dépôt privé. L’adresse change : réinstallez l’icône et reliez à nouveau l’assistant.
