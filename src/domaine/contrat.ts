/**
 * Le contrat d'échange « mariage.v1 ».
 *
 * Une seule définition par opération : elle sert à vérifier, à convertir en opérations du carnet, à raconter
 * l'aperçu en français, à produire le schéma JSON joint aux résumés et celui des outils MCP.
 */
import { nomCategorie } from './categories.ts';
import { CATEGORIES, PRESENCES, PRESTATIONS, definition, type Prestation } from './schema.ts';
import { cleTexte, dateMoyenne, euros } from './format.ts';
import { estDate, estUrl, estUuid } from './validation.ts';
import { nomFiche } from './decisions.ts';
import { fiche, toutes, type Etat, type FicheBrute, type Operation, type OperationContrat } from './types.ts';
import { lire, stable } from './fusion.ts';

export const SCHEMA = 'mariage.v1';
type ChampContrat = {
  d: string; requis?: true;
  t: 'texte' | 'date' | 'url' | 'entier' | 'centimes' | 'id' | 'choix' | 'choix_liste' | 'montants' | 'sources' | 'textes';
  valeurs?: readonly string[]; max?: number;
};
type Def = {
  description: string;
  /** « direct » : ajout réversible. « validation » : toujours relu par un humain dans l'app. */
  mode: 'direct' | 'validation';
  cible?: string;
  champs: Record<string, ChampContrat>;
  versCarnet: (d: Record<string, any>, o: OperationContrat, e: Etat, uid: () => string) => Operation[];
};
const t = (d: string, max = 300) => ({ t: 'texte', d, max }) as const;
const QUI = ['Rebecca', 'Laurent', 'Ensemble'] as const;
const PREST = Object.keys(PRESTATIONS) as Prestation[];
const NOTES = t('Précisions', 8000);
const def = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const modifier = (o: OperationContrat, champs: Record<string, unknown>): Operation[] => [{ action: 'modifier', id: o.target_id!, base: o.expected_version, strict: true, champs }];

const champsTache = {
  title: { ...t('Ce qu’il faut faire', 240) }, assignee: { t: 'choix', valeurs: QUI, d: 'Rebecca, Laurent ou Ensemble' }, due_date: { t: 'date', d: 'Échéance AAAA-MM-JJ' }, notes: NOTES,
} as const;
const versTache = (d: Record<string, any>) => def({ titre: d.title, assignee: d.assignee, echeance: d.due_date, notes: d.notes });
const champsPrestataire = {
  name: t('Nom du lieu ou du prestataire', 160), category: { ...t('Catégorie', 60), d: `Catégorie, par exemple : ${CATEGORIES.join(', ')}` }, city: t('Ville', 120),
  source_url: { t: 'url', d: 'Page où l’information a été lue' }, checked_on: { t: 'date', d: 'Date de consultation AAAA-MM-JJ' },
  website: { t: 'url', d: 'Site officiel' }, email: t('Courriel professionnel'), phone: t('Téléphone professionnel'),
  seated_capacity: { t: 'entier', d: 'Capacité assise' }, standing_capacity: { t: 'entier', d: 'Capacité debout' }, notes: NOTES,
} as const;
const versPrestataire = (d: Record<string, any>) => def({
  nom: d.name, categorie: typeof d.category === 'string' ? nomCategorie(d.category) : d.category, ville: d.city, source_url: d.source_url, consulte_le: d.checked_on, site: d.website, email: d.email, telephone: d.phone,
  capacite_assise: d.seated_capacity, capacite_debout: d.standing_capacity, notes: d.notes,
});
const oblige = <C extends Record<string, ChampContrat>>(champs: C, ...cles: (keyof C)[]) =>
  Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, cles.includes(k) ? { ...v, requis: true } : v])) as Record<string, ChampContrat>;

export const OPERATIONS: Record<string, Def> = {
  'task.create': { mode: 'direct', description: 'Ajouter une tâche.', champs: oblige(champsTache, 'title'), versCarnet: (d, _o, _e, uid) => [{ action: 'creer', type: 'tache', id: uid(), champs: { ...versTache(d), statut: 'a_faire' } }] },
  'idea.create': {
    mode: 'direct', description: 'Déposer une idée dans « À classer ».', champs: oblige({ title: t('L’idée', 240), notes: NOTES, source_url: { t: 'url', d: 'Lien' } }, 'title'),
    versCarnet: (d, _o, _e, uid) => [{ action: 'creer', type: 'idee', id: uid(), champs: def({ titre: d.title, notes: d.notes, source_url: d.source_url, statut: 'a_classer' }) }],
  },
  'vendor.create': {
    mode: 'direct', description: 'Ajouter une piste de lieu ou de prestataire. La disponibilité reste « À vérifier ».', champs: oblige(champsPrestataire, 'name', 'category'),
    versCarnet: (d, _o, _e, uid) => [{ action: 'creer', type: 'prestataire', id: uid(), champs: { ...versPrestataire(d), statut: 'piste', disponibilite: 'a_verifier', source_nature: 'assistant' } }],
  },
  'question.create': {
    mode: 'direct', description: 'Ajouter une question à poser à un prestataire.', champs: oblige({ vendor_id: { t: 'id', d: 'Identifiant du prestataire' }, text: t('La question', 400) }, 'vendor_id', 'text'),
    versCarnet: (d, _o, _e, uid) => [{ action: 'creer', type: 'question', id: uid(), champs: { prestataire_id: d.vendor_id, texte: d.text, statut: 'ouverte' } }],
  },
  'quote.create': {
    mode: 'direct',
    description: 'Enregistrer un devis candidat. Omettre tout ce qui n’est pas écrit dans le document : un prix absent reste inconnu.',
    champs: oblige({
      vendor_id: { t: 'id', d: 'Identifiant du prestataire' }, label: t('Nom de la formule', 160),
      total_cents: { t: 'centimes', d: 'Montant total en centimes (forfait)' }, tax: { t: 'choix', valeurs: ['ttc', 'ht', 'inconnu'], d: 'ttc, ht ou inconnu' },
      fixed_cents: { t: 'centimes', d: 'Part fixe en centimes, si le reste est par personne' },
      moment_id: { t: 'id', d: 'Moment concerné par le tarif par personne' },
      adult_price_cents: { t: 'centimes', d: 'Prix par adulte en centimes' }, child_price_cents: { t: 'centimes', d: 'Prix par enfant en centimes' }, minimum_adults: { t: 'entier', d: 'Nombre minimal d’adultes facturés' },
      headcount: { t: 'entier', d: 'Effectif indiqué sur le devis' },
      included: { t: 'choix_liste', valeurs: PREST, d: `Prestations explicitement incluses, parmi : ${PREST.join(', ')}` },
      not_offered: { t: 'choix_liste', valeurs: PREST, d: 'Prestations explicitement non proposées' },
      extras_cents: { t: 'montants', valeurs: PREST, d: 'Suppléments en centimes par prestation, null si le prix n’est pas donné' },
      deposit_cents: { t: 'centimes', d: 'Acompte demandé en centimes' }, security_deposit_cents: { t: 'centimes', d: 'Caution restituable en centimes' },
      cancellation_terms: t('Conditions d’annulation', 8000), exclusions: t('Exclusions', 8000), season: t('Saison concernée'),
      service_date: { t: 'date', d: 'Date de la prestation' }, received_on: { t: 'date', d: 'Date du devis' }, valid_until: { t: 'date', d: 'Valable jusqu’au' },
      sources: { t: 'sources', d: 'Passages du document : [{ "field": "total_cents", "passage": "…", "page": "2" }]' },
      uncertainties: { t: 'textes', d: 'Points incertains à vérifier' }, notes: NOTES,
    } as Record<string, ChampContrat>, 'vendor_id'),
    versCarnet: (d, _o, e, uid) => {
      const parTete = d.adult_price_cents !== undefined || d.child_price_cents !== undefined;
      const prestations: Record<string, string> = {}; const supplements: Record<string, number> = {};
      for (const k of d.included ?? []) prestations[k] = 'inclus';
      for (const k of d.not_offered ?? []) prestations[k] = 'absent';
      for (const [k, v] of Object.entries(d.extras_cents ?? {})) { prestations[k] = 'en_sus'; if (typeof v === 'number') supplements[k] = v; }
      const anciens = toutes(e, 'devis').filter((x) => x.data.prestataire_id === d.vendor_id && cleTexte(x.data.libelle ?? '') === cleTexte(d.label ?? '')).length;
      return [{
        action: 'creer', type: 'devis', id: uid(), champs: def({
          prestataire_id: d.vendor_id, libelle: d.label, statut: 'candidat', version: anciens + 1, base: parTete ? 'par_personne' : 'forfait', montant: d.total_cents, ttc: d.tax ?? 'inconnu', fixe: d.fixed_cents,
          tarifs: parTete ? [def({ moment_id: d.moment_id, adulte: d.adult_price_cents, enfant: d.child_price_cents, minimum: d.minimum_adults })] : undefined,
          effectif_reference: d.headcount, prestations: Object.keys(prestations).length ? prestations : undefined, supplements: Object.keys(supplements).length ? supplements : undefined,
          acompte: d.deposit_cents, caution: d.security_deposit_cents, annulation: d.cancellation_terms, exclusions: d.exclusions, saison: d.season, date_prestation: d.service_date, recu_le: d.received_on, valable_jusqu: d.valid_until,
          sources: d.sources?.map((s: Record<string, string>) => def({ champ: s.field, passage: s.passage, page: s.page })), incertitudes: d.uncertainties, notes: d.notes,
        }),
      }];
    },
  },
  'inspiration.create': {
    mode: 'direct', description: 'Ajouter une inspiration à une planche de style. Une épingle Pinterest s’ajoute par son lien : le carnet affiche l’image.', champs: oblige({ title: t('Titre', 160), note: t('Ce qui plaît', 8000), source_url: { t: 'url', d: 'Lien' }, board_id: { t: 'id', d: 'Identifiant de la planche' } }, 'title'),
    versCarnet: (d, _o, _e, uid) => [{ action: 'creer', type: 'inspiration', id: uid(), champs: def({ titre: d.title, note: d.note, source_url: d.source_url, planche_id: d.board_id, genre: d.source_url ? 'lien' : undefined }) }],
  },
  'task.update': { mode: 'direct', cible: 'tache', description: 'Modifier une tâche existante.', champs: champsTache, versCarnet: (d, o) => modifier(o, versTache(d)) },
  'vendor.update': { mode: 'direct', cible: 'prestataire', description: 'Compléter une fiche de prestataire.', champs: champsPrestataire, versCarnet: (d, o) => modifier(o, versPrestataire(d)) },
  'idea.update': { mode: 'direct', cible: 'idee', description: 'Modifier une idée.', champs: { title: t('L’idée', 240), notes: NOTES, source_url: { t: 'url', d: 'Lien' } }, versCarnet: (d, o) => modifier(o, def({ titre: d.title, notes: d.notes, source_url: d.source_url })) },

  'expense.propose': {
    mode: 'validation', description: 'Proposer une dépense, déjà réglée ou non. Rien n’est enregistré avant relecture dans l’app.',
    champs: oblige({
      label: t('Libellé', 160), amount_cents: { t: 'centimes', d: 'Montant TTC en centimes' }, budget_line_id: { t: 'id', d: 'Poste de budget' }, vendor_id: { t: 'id', d: 'Prestataire' }, quote_id: { t: 'id', d: 'Devis' },
      kind: { t: 'choix', valeurs: ['engagement', 'achat', 'caution', 'frais_annulation'], d: 'engagement (contrat), achat (direct), caution ou frais_annulation' },
      date: { t: 'date', d: 'Date de la dépense' }, paid_on: { t: 'date', d: 'Date de règlement, si c’est déjà payé' }, due_on: { t: 'date', d: 'Échéance, si c’est à payer' },
      payer: { t: 'choix', valeurs: [...QUI, 'Autre'], d: 'Qui a payé' }, notes: NOTES,
    } as Record<string, ChampContrat>, 'label', 'amount_cents'),
    versCarnet: (d, _o, _e, uid) => {
      const id = uid();
      const ops: Operation[] = [{ action: 'creer', type: 'depense', id, champs: def({ libelle: d.label, montant: d.amount_cents, nature: d.kind ?? (d.paid_on ? 'achat' : 'engagement'), statut: 'engagee', poste_id: d.budget_line_id, prestataire_id: d.vendor_id, devis_id: d.quote_id, date: d.date ?? d.paid_on, notes: d.notes }) }];
      if (d.paid_on || d.due_on) ops.push({ action: 'creer', type: 'paiement', id: uid(), champs: def({ depense_id: id, montant: d.amount_cents, sens: 'sortie', paye_le: d.paid_on, prevu_le: d.due_on, payeur: d.payer }) });
      return ops;
    },
  },
  'attendance.propose': {
    mode: 'validation', cible: 'invite', description: 'Proposer un changement de présence pour une personne et un moment précis. La cible est l’invité.',
    champs: oblige({ moment_id: { t: 'id', d: 'Identifiant du moment' }, status: { t: 'choix', valeurs: Object.keys(PRESENCES), d: Object.entries(PRESENCES).map(([k, v]) => `${k} (${v})`).join(', ') } }, 'moment_id', 'status'),
    versCarnet: (d, o) => modifier(o, { [`presences.${d.moment_id}`]: d.status }),
  },
  'record.delete.propose': {
    mode: 'validation', cible: '*', description: 'Proposer la suppression d’une fiche.', champs: { reason: t('Raison', 400) },
    versCarnet: (_d, o) => [{ action: 'supprimer', id: o.target_id!, base: o.expected_version }],
  },
};

function verifierChamp(c: ChampContrat, v: unknown): string | null {
  switch (c.t) {
    case 'texte': return typeof v !== 'string' ? 'doit être un texte' : c.requis && !v.trim() ? 'est vide' : v.length > (c.max ?? 300) ? `dépasse ${c.max ?? 300} caractères` : null;
    case 'date': return estDate(v) ? null : 'doit être une date AAAA-MM-JJ';
    case 'url': return estUrl(v) ? null : 'doit être un lien http(s)';
    case 'id': return estUuid(v) ? null : 'doit être un identifiant du carnet';
    case 'entier': return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 5000 ? null : 'doit être un nombre entier';
    case 'centimes': return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1_000_000_000 ? null : 'doit être un montant entier en centimes';
    case 'choix': return c.valeurs!.includes(v as string) ? null : `doit valoir ${c.valeurs!.join(', ')}`;
    case 'choix_liste': return Array.isArray(v) && v.every((x) => c.valeurs!.includes(x)) ? null : `doit être une liste parmi ${c.valeurs!.join(', ')}`;
    case 'textes': return Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === 'string' && x.length <= 300) ? null : 'doit être une liste de textes';
    case 'montants': return v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, x]) => c.valeurs!.includes(k) && (x === null || (Number.isInteger(x) && (x as number) >= 0))) ? null : 'doit associer une prestation à un montant en centimes ou null';
    case 'sources': return Array.isArray(v) && v.length <= 60 && v.every((x) => x && typeof x === 'object' && typeof x.field === 'string') ? null : 'doit être une liste { field, passage, page }';
  }
}

export type LigneApercu = { champ: string; avant?: string; apres: string };
export type EtatImport = 'pret' | 'attention' | 'deja_execute' | 'bloque';
export type Analyse = {
  op: OperationContrat; etat: EtatImport; mode: 'direct' | 'validation'; phrase: string; lignes: LigneApercu[]; erreurs: string[]; avertissements: string[];
  /** vide si l'opération n'est pas applicable */
  operations: Operation[];
};

/** Vérifie une opération et la traduit. Aucune écriture ici. */
export function analyserOperation(e: Etat, brut: unknown, uid: () => string = () => crypto.randomUUID()): Analyse {
  const op = (brut && typeof brut === 'object' ? brut : {}) as OperationContrat;
  const a: Analyse = { op, etat: 'pret', mode: 'direct', phrase: 'Proposition illisible', lignes: [], erreurs: [], avertissements: [], operations: [] };
  const bloquer = (m: string) => { a.erreurs.push(m); a.etat = 'bloque'; };
  if (typeof op.id !== 'string' || !/^[\w.:-]{1,120}$/.test(op.id)) bloquer('Un identifiant « id » stable est nécessaire (lettres, chiffres, tirets).');
  const d = OPERATIONS[op.type];
  if (!d) { bloquer(`Opération inconnue : ${String(op.type ?? 'sans type')}. Opérations admises : ${Object.keys(OPERATIONS).join(', ')}.`); return a; }
  a.mode = d.mode;
  const data = (op.data && typeof op.data === 'object' && !Array.isArray(op.data) ? op.data : {}) as Record<string, unknown>;

  const propre: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    const c = d.champs[k];
    if (!c) { a.avertissements.push(`Champ ignoré : « ${k} » n’existe pas dans ${op.type}.`); continue; }
    if (v === null || v === '') { a.avertissements.push(`« ${k} » est vide : traité comme inconnu.`); continue; }
    const m = verifierChamp(c, v);
    if (m) bloquer(`« ${k} » ${m}.`); else propre[k] = v;
  }
  for (const [k, c] of Object.entries(d.champs)) if (c.requis && propre[k] === undefined && !a.erreurs.some((x) => x.startsWith(`« ${k} »`))) bloquer(`« ${k} » est obligatoire.`);

  let cible: FicheBrute | undefined;
  if (d.cible) {
    if (!estUuid(op.target_id)) bloquer('Une modification exige « target_id », l’identifiant de la fiche.');
    else if (!Number.isInteger(op.expected_version)) bloquer('Une modification exige « expected_version », la version lue.');
    else {
      cible = e.fiches.get(op.target_id);
      if (!cible || cible.supprime_le || (d.cible !== '*' && cible.type !== d.cible)) bloquer('La fiche visée n’existe pas ou plus.');
      else if (cible.version !== op.expected_version) bloquer(`Proposition périmée : « ${nomFiche(e, cible)} » a changé (version ${cible.version}, la proposition se fonde sur la ${op.expected_version}). À relire avant de reproposer.`);
      else if (!Object.keys(propre).length && op.type !== 'record.delete.propose') bloquer('Aucun champ à modifier.');
    }
  } else if (op.target_id !== undefined) a.avertissements.push('« target_id » est ignoré pour une création.');

  for (const [k, type] of [['vendor_id', 'prestataire'], ['quote_id', 'devis'], ['budget_line_id', 'poste'], ['moment_id', 'moment'], ['board_id', 'planche']] as const) {
    if (propre[k] && !fiche(e, type, propre[k] as string)) bloquer(`« ${k} » ne correspond à aucune fiche ${definition(type)!.l.toLowerCase()}.`);
  }
  if (op.type === 'quote.create' && (propre.adult_price_cents !== undefined || propre.child_price_cents !== undefined) && !propre.moment_id) bloquer('Un tarif par personne exige « moment_id ».');

  a.phrase = raconterOperation(e, op.type, propre, cible);
  if (a.erreurs.length) return a;
  a.operations = d.versCarnet(propre, op, e, uid);
  a.lignes = lignesApercu(e, a.operations);
  a.avertissements.push(...doublons(e, op.type, propre));
  if (a.avertissements.some((x) => x.startsWith('Doublon'))) a.etat = 'attention';
  return a;
}

function raconterOperation(e: Etat, type: string, d: Record<string, any>, cible?: FicheBrute): string {
  const nom = cible ? `« ${nomFiche(e, cible)} »` : '';
  const chez = fiche(e, 'prestataire', d.vendor_id)?.data.nom;
  switch (type) {
    case 'task.create': return `Ajouter la tâche « ${d.title ?? '…'} »${d.assignee ? ` pour ${d.assignee === 'Ensemble' ? 'vous deux' : d.assignee}` : ''}`;
    case 'idea.create': return `Déposer l’idée « ${d.title ?? '…'} »`;
    case 'vendor.create': return `Ajouter la piste « ${d.name ?? '…'} » (${d.category ?? '…'}${d.city ? `, ${d.city}` : ''})`;
    case 'question.create': return `Demander à ${chez ?? '…'} : « ${d.text ?? '…'} »`;
    case 'quote.create': return `Enregistrer un devis candidat de ${chez ?? '…'}${d.total_cents !== undefined ? `, ${euros(d.total_cents)}` : d.adult_price_cents !== undefined ? `, ${euros(d.adult_price_cents)} par adulte` : ', prix inconnu'}`;
    case 'inspiration.create': return `Ajouter l’inspiration « ${d.title ?? '…'} »`;
    case 'expense.propose': return `${d.paid_on ? 'Enregistrer un paiement' : 'Ajouter une dépense'} de ${d.amount_cents !== undefined ? euros(d.amount_cents) : '…'} : « ${d.label ?? '…'} »`;
    case 'attendance.propose': return `${nom || 'Un invité'} : ${PRESENCES[d.status as keyof typeof PRESENCES]?.toLowerCase() ?? '…'} (${fiche(e, 'moment', d.moment_id)?.data.nom ?? '…'})`;
    case 'record.delete.propose': return `Supprimer ${nom || 'une fiche'}`;
    default: return `Modifier ${nom || 'une fiche'}`;
  }
}
/** Une valeur, telle qu'on la lit dans l'app. */
export function lireValeur(e: Etat, type: string, cle: string, v: unknown): string {
  if (v === undefined || v === null || v === '') return 'vide';
  const racine = cle.split('.')[0];
  const base = definition(type)?.champs[racine];
  const s = base?.t === 'carte' && cle.includes('.') ? base.de : base;
  switch (s?.t) {
    case 'centimes': return euros(v as number);
    case 'date': return dateMoyenne(v as string);
    case 'bool': return v ? 'oui' : 'non';
    case 'choix': return s.valeurs[v as string] ?? String(v);
    case 'ref': return nomFiche(e, e.fiches.get(v as string));
    case 'refs': return (v as string[]).map((x) => nomFiche(e, e.fiches.get(x))).join(', ');
    case 'liste': return (v as string[]).join(', ');
    case 'carte': return Object.entries(v as object).map(([k, x]) => `${racine === 'prestations' || racine === 'supplements' ? (PRESTATIONS[k as Prestation] ?? k) : nomFiche(e, e.fiches.get(k))} : ${lireValeur(e, type, `${racine}.${k}`, x)}`).join(', ');
    case 'json':
      if (racine === 'tarifs') return (v as any[]).map((x) => `${fiche(e, 'moment', x.moment_id)?.data.nom ?? 'Moment'} ${x.adulte != null ? `${euros(x.adulte)}/adulte` : ''}${x.enfant != null ? `, ${euros(x.enfant)}/enfant` : ''}${x.minimum ? `, minimum ${x.minimum}` : ''}`).join(' ; ');
      if (racine === 'sources') return (v as any[]).map((x) => `${x.champ}${x.page ? ` (p. ${x.page})` : ''}${x.passage ? ` : « ${x.passage} »` : ''}`).join(' ; ');
      return stable(v);
    default: return String(v);
  }
}
export function libelleChamp(e: Etat, type: string, cle: string): string {
  const [racine, sous] = cle.split('.');
  const l = definition(type)?.champs[racine]?.l ?? racine;
  return sous ? `${l} · ${e.fiches.has(sous) ? nomFiche(e, e.fiches.get(sous)) : (PRESTATIONS[sous as Prestation] ?? sous)}` : l;
}
export function lignesApercu(e: Etat, ops: Operation[]): LigneApercu[] {
  return ops.flatMap((o): LigneApercu[] => {
    if (o.action === 'supprimer') return [{ champ: 'Fiche', avant: nomFiche(e, e.fiches.get(o.id)), apres: 'supprimée' }];
    if (o.action === 'restaurer') return [];
    const f = e.fiches.get(o.id); const type = o.action === 'creer' ? o.type : f?.type ?? '';
    return Object.entries(o.champs).filter(([k]) => o.action === 'modifier' || !['statut', 'disponibilite', 'source_nature', 'base', 'version', 'sens', 'depense_id'].includes(k)).map(([k, v]) => ({
      champ: libelleChamp(e, type, k), apres: lireValeur(e, type, k, v), ...(o.action === 'modifier' ? { avant: lireValeur(e, type, k, f ? lire(f.data, k) : undefined) } : {}),
    }));
  });
}
function doublons(e: Etat, type: string, d: Record<string, any>): string[] {
  const meme = (a: string | undefined, b: string | undefined) => !!a && !!b && cleTexte(a) === cleTexte(b);
  const r: string[] = [];
  if (type === 'task.create' && toutes(e, 'tache').some((x) => meme(x.data.titre, d.title))) r.push('Doublon probable : une tâche porte déjà ce titre.');
  if (type === 'idea.create' && toutes(e, 'idee').some((x) => meme(x.data.titre, d.title))) r.push('Doublon probable : cette idée est déjà notée.');
  if (type === 'vendor.create' && toutes(e, 'prestataire').some((x) => meme(x.data.nom, d.name))) r.push('Doublon probable : un prestataire porte déjà ce nom.');
  if (type === 'question.create' && toutes(e, 'question').some((x) => x.data.prestataire_id === d.vendor_id && meme(x.data.texte, d.text))) r.push('Doublon probable : cette question est déjà notée.');
  if (type === 'quote.create' && toutes(e, 'devis').some((x) => x.data.prestataire_id === d.vendor_id && d.total_cents !== undefined && x.data.montant === d.total_cents && meme(x.data.libelle ?? 'x', d.label ?? 'x'))) r.push('Doublon probable : ce devis semble déjà enregistré.');
  if (type === 'expense.propose' && toutes(e, 'depense').some((x) => x.data.montant === d.amount_cents && meme(x.data.libelle, d.label))) r.push('Doublon probable : même libellé et même montant.');
  return r;
}

export type LectureImport = { ok: false; message: string } | { ok: true; analyses: Analyse[] };
/** Lit un bloc collé depuis un chat, même entouré de texte ou de ```json. */
export function lireImport(e: Etat, texte: string, uid?: () => string): LectureImport {
  let brut: unknown;
  const dedans = /```(?:json)?\s*([\s\S]*?)```/.exec(texte)?.[1] ?? texte;
  const bloc = dedans.slice(dedans.indexOf('{'), dedans.lastIndexOf('}') + 1);
  try { brut = JSON.parse(bloc); } catch { return { ok: false, message: 'Ce texte ne contient pas de bloc JSON lisible. Copiez la réponse entière de l’assistant, accolades comprises.' }; }
  const doc = brut as { schema?: unknown; operations?: unknown };
  if (doc.schema !== SCHEMA) return { ok: false, message: `Format inattendu : le bloc doit commencer par "schema": "${SCHEMA}".` };
  if (!Array.isArray(doc.operations) || !doc.operations.length) return { ok: false, message: 'Le bloc ne contient aucune opération.' };
  if (doc.operations.length > 100) return { ok: false, message: 'Cent opérations au plus à la fois.' };
  const vus = new Set<string>();
  const analyses = doc.operations.map((o) => {
    const a = analyserOperation(e, o, uid);
    if (a.op.id && vus.has(a.op.id)) { a.etat = 'bloque'; a.erreurs.push('Cet identifiant apparaît deux fois dans le bloc.'); a.operations = []; }
    vus.add(a.op.id);
    return a;
  });
  return { ok: true, analyses };
}
export const cleContrat = (id: string) => `contrat:${id}`;

// ───────────── Schémas JSON ─────────────

const jsonChamp = (c: ChampContrat): Record<string, unknown> => {
  const description = c.d;
  switch (c.t) {
    case 'date': return { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description };
    case 'url': return { type: 'string', pattern: '^https?://', description };
    case 'id': return { type: 'string', description };
    case 'entier': case 'centimes': return { type: 'integer', minimum: 0, description };
    case 'choix': return { type: 'string', enum: c.valeurs, description };
    case 'choix_liste': return { type: 'array', items: { type: 'string', enum: c.valeurs }, description };
    case 'textes': return { type: 'array', items: { type: 'string' }, description };
    case 'montants': return { type: 'object', additionalProperties: { type: ['integer', 'null'] }, description };
    case 'sources': return { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, passage: { type: 'string' }, page: { type: 'string' } }, required: ['field'] }, description };
    default: return { type: 'string', maxLength: c.max, description };
  }
};
export function schemaDonnees(type: string) {
  const d = OPERATIONS[type];
  return { type: 'object', properties: Object.fromEntries(Object.entries(d.champs).map(([k, c]) => [k, jsonChamp(c)])), required: Object.entries(d.champs).filter(([, c]) => c.requis).map(([k]) => k), additionalProperties: false };
}
export const schemaContrat = (types = Object.keys(OPERATIONS)) => ({
  $schema: 'https://json-schema.org/draft/2020-12/schema', title: SCHEMA, type: 'object', required: ['schema', 'operations'],
  properties: {
    schema: { const: SCHEMA },
    operations: {
      type: 'array', minItems: 1, maxItems: 100,
      items: { oneOf: types.map((x) => ({
        title: x, description: OPERATIONS[x].description, type: 'object', required: ['id', 'type', 'data', ...(OPERATIONS[x].cible ? ['target_id', 'expected_version'] : [])],
        properties: { id: { type: 'string', description: 'Identifiant stable, identique à chaque nouvelle tentative de la même action' }, type: { const: x }, ...(OPERATIONS[x].cible ? { target_id: { type: 'string' }, expected_version: { type: 'integer' } } : {}), data: schemaDonnees(x) },
      })) },
    },
  },
});
/** Version courte et lisible, pour un résumé collé dans un chat. */
export function documenter(types: string[]): string {
  return types.map((x) => {
    const d = OPERATIONS[x]; const champ = ([k, c]: [string, ChampContrat]) => `${k} (${c.d})`;
    const req = Object.entries(d.champs).filter(([, c]) => c.requis); const fac = Object.entries(d.champs).filter(([, c]) => !c.requis);
    return `- ${x} : ${d.description}${d.cible ? ' Exige aussi target_id et expected_version à côté de data.' : ''}\n  Obligatoire : ${req.map(champ).join(' ; ') || 'au moins un champ'}\n  Facultatif : ${fac.map(champ).join(' ; ') || 'aucun'}`;
  }).join('\n');
}
