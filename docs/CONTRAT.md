# Contrat d’échange `mariage.v1`

Fichier produit par `npm run contrat`. Le même contrat sert à l’import dans l’app, au serveur MCP et à l’API.

- `id` : identifiant stable de l’opération. Le renvoyer à l’identique ne crée pas de doublon ; le réutiliser avec un autre contenu est refusé.
- Montants en centimes, dates en `AAAA-MM-JJ`, heures en `HH:MM`.
- Création : pas de cible. Modification : `target_id` et `expected_version` obligatoires.
- Un champ facultatif inconnu est ignoré et signalé.
- Une opération « à valider » ne change rien tant que l’un de vous deux ne l’a pas acceptée dans l’app. Cette validation n’est pas un accord à deux.

```json
{
  "schema": "mariage.v1",
  "operations": [
    {
      "id": "visite-test-01",
      "type": "task.create",
      "data": {
        "title": "Demander si le ménage est inclus dans la location",
        "assignee": "Laurent"
      }
    }
  ]
}
```

## `task.create`

Ajouter une tâche. Écriture directe, annulable.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `title` | oui | texte | Ce qu’il faut faire |
| `assignee` |  | `Rebecca`, `Laurent`, `Ensemble` | Rebecca, Laurent ou Ensemble |
| `due_date` |  | texte | Échéance AAAA-MM-JJ |
| `notes` |  | texte | Précisions |

## `idea.create`

Déposer une idée dans « À classer ». Écriture directe, annulable.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `title` | oui | texte | L’idée |
| `notes` |  | texte | Précisions |
| `source_url` |  | texte | Lien |

## `vendor.create`

Ajouter une piste de lieu ou de prestataire. La disponibilité reste « À vérifier ». Écriture directe, annulable.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `name` | oui | texte | Nom du lieu ou du prestataire |
| `category` | oui | texte | Catégorie, par exemple : Lieu, Traiteur, Photographe, Vidéaste, DJ, Musiciens, Fleuriste, Hébergement, Transport, Pâtissier, Tenue, Coiffure et maquillage, Location, Papeterie, Officiant, Alliances |
| `city` |  | texte | Ville |
| `source_url` |  | texte | Page où l’information a été lue |
| `checked_on` |  | texte | Date de consultation AAAA-MM-JJ |
| `website` |  | texte | Site officiel |
| `email` |  | texte | Courriel professionnel |
| `phone` |  | texte | Téléphone professionnel |
| `seated_capacity` |  | nombre entier | Capacité assise |
| `standing_capacity` |  | nombre entier | Capacité debout |
| `notes` |  | texte | Précisions |

## `question.create`

Ajouter une question à poser à un prestataire. Écriture directe, annulable.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `vendor_id` | oui | texte | Identifiant du prestataire |
| `text` | oui | texte | La question |

## `quote.create`

Enregistrer un devis candidat. Omettre tout ce qui n’est pas écrit dans le document : un prix absent reste inconnu. Écriture directe, annulable.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `vendor_id` | oui | texte | Identifiant du prestataire |
| `label` |  | texte | Nom de la formule |
| `total_cents` |  | nombre entier | Montant total en centimes (forfait) |
| `tax` |  | `ttc`, `ht`, `inconnu` | ttc, ht ou inconnu |
| `fixed_cents` |  | nombre entier | Part fixe en centimes, si le reste est par personne |
| `moment_id` |  | texte | Moment concerné par le tarif par personne |
| `adult_price_cents` |  | nombre entier | Prix par adulte en centimes |
| `child_price_cents` |  | nombre entier | Prix par enfant en centimes |
| `minimum_adults` |  | nombre entier | Nombre minimal d’adultes facturés |
| `headcount` |  | nombre entier | Effectif indiqué sur le devis |
| `included` |  | liste de `personnel`, `service`, `boissons`, `mobilier`, `vaisselle`, `bouchon`, `heures_sup`, `menage`, `livraison`, `couchages`, `brunch` | Prestations explicitement incluses, parmi : personnel, service, boissons, mobilier, vaisselle, bouchon, heures_sup, menage, livraison, couchages, brunch |
| `not_offered` |  | liste de `personnel`, `service`, `boissons`, `mobilier`, `vaisselle`, `bouchon`, `heures_sup`, `menage`, `livraison`, `couchages`, `brunch` | Prestations explicitement non proposées |
| `extras_cents` |  | objet | Suppléments en centimes par prestation, null si le prix n’est pas donné |
| `deposit_cents` |  | nombre entier | Acompte demandé en centimes |
| `security_deposit_cents` |  | nombre entier | Caution restituable en centimes |
| `cancellation_terms` |  | texte | Conditions d’annulation |
| `exclusions` |  | texte | Exclusions |
| `season` |  | texte | Saison concernée |
| `service_date` |  | texte | Date de la prestation |
| `received_on` |  | texte | Date du devis |
| `valid_until` |  | texte | Valable jusqu’au |
| `sources` |  | liste de objet | Passages du document : [{ "field": "total_cents", "passage": "…", "page": "2" }] |
| `uncertainties` |  | liste de texte | Points incertains à vérifier |
| `notes` |  | texte | Précisions |

## `inspiration.create`

Ajouter une inspiration à une planche de style. Une épingle Pinterest s’ajoute par son lien : le carnet affiche l’image. Écriture directe, annulable.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `title` | oui | texte | Titre |
| `note` |  | texte | Ce qui plaît |
| `source_url` |  | texte | Lien |
| `board_id` |  | texte | Identifiant de la planche |

## `task.update`

Modifier une tâche existante. Écriture directe, annulable. Exige `target_id` et `expected_version`.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `title` |  | texte | Ce qu’il faut faire |
| `assignee` |  | `Rebecca`, `Laurent`, `Ensemble` | Rebecca, Laurent ou Ensemble |
| `due_date` |  | texte | Échéance AAAA-MM-JJ |
| `notes` |  | texte | Précisions |

## `vendor.update`

Compléter une fiche de prestataire. Écriture directe, annulable. Exige `target_id` et `expected_version`.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `name` |  | texte | Nom du lieu ou du prestataire |
| `category` |  | texte | Catégorie, par exemple : Lieu, Traiteur, Photographe, Vidéaste, DJ, Musiciens, Fleuriste, Hébergement, Transport, Pâtissier, Tenue, Coiffure et maquillage, Location, Papeterie, Officiant, Alliances |
| `city` |  | texte | Ville |
| `source_url` |  | texte | Page où l’information a été lue |
| `checked_on` |  | texte | Date de consultation AAAA-MM-JJ |
| `website` |  | texte | Site officiel |
| `email` |  | texte | Courriel professionnel |
| `phone` |  | texte | Téléphone professionnel |
| `seated_capacity` |  | nombre entier | Capacité assise |
| `standing_capacity` |  | nombre entier | Capacité debout |
| `notes` |  | texte | Précisions |

## `idea.update`

Modifier une idée. Écriture directe, annulable. Exige `target_id` et `expected_version`.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `title` |  | texte | L’idée |
| `notes` |  | texte | Précisions |
| `source_url` |  | texte | Lien |

## `expense.propose`

Proposer une dépense, déjà réglée ou non. Rien n’est enregistré avant relecture dans l’app. À valider dans l’app.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `label` | oui | texte | Libellé |
| `amount_cents` | oui | nombre entier | Montant TTC en centimes |
| `budget_line_id` |  | texte | Poste de budget |
| `vendor_id` |  | texte | Prestataire |
| `quote_id` |  | texte | Devis |
| `kind` |  | `engagement`, `achat`, `caution`, `frais_annulation` | engagement (contrat), achat (direct), caution ou frais_annulation |
| `date` |  | texte | Date de la dépense |
| `paid_on` |  | texte | Date de règlement, si c’est déjà payé |
| `due_on` |  | texte | Échéance, si c’est à payer |
| `payer` |  | `Rebecca`, `Laurent`, `Ensemble`, `Autre` | Qui a payé |
| `notes` |  | texte | Précisions |

## `attendance.propose`

Proposer un changement de présence pour une personne et un moment précis. La cible est l’invité. À valider dans l’app. Exige `target_id` et `expected_version`.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `moment_id` | oui | texte | Identifiant du moment |
| `status` | oui | `non_invite`, `a_inviter`, `en_attente`, `present`, `absent` | non_invite (Non invité), a_inviter (À inviter), en_attente (En attente), present (Présent), absent (Absent) |

## `record.delete.propose`

Proposer la suppression d’une fiche. À valider dans l’app. Exige `target_id` et `expected_version`.

| Champ | Obligatoire | Valeur | Précision |
| --- | --- | --- | --- |
| `reason` |  | texte | Raison |

## Ce qu’aucune opération ne permet

Payer, signer, réserver, envoyer un message, voter, donner un accord, lire une allergie, une adresse, un numéro de téléphone d’invité ou un fichier.
