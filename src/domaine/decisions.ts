import { euros, dateMoyenne } from './format.ts';
import { definition, type OptionDecision, type Profil } from './schema.ts';
import { fiche, projet, toutes, type Avis, type Etat, type Fiche, type FicheBrute, type ValeurAvis } from './types.ts';
import { egal } from './fusion.ts';
import { montantDevis } from './budget.ts';

export const LIBELLE_AVIS: Record<ValeurAvis, string> = { adore: 'J’adore', pourquoi_pas: 'Pourquoi pas', sans_moi: 'Sans moi' };

export const devisDe = (e: Etat, prestataireId: string) =>
  toutes(e, 'devis').filter((d) => d.data.prestataire_id === prestataireId).sort((a, b) => (b.data.version ?? 1) - (a.data.version ?? 1) || b.cree_le.localeCompare(a.cree_le));
/** L'offre qui compte pour un prestataire : la signée, sinon la dernière encore en lice. */
export const offreCourante = (e: Etat, prestataireId: string) => {
  const l = devisDe(e, prestataireId);
  return l.find((d) => d.data.statut === 'signe') ?? l.find((d) => (d.data.statut ?? 'candidat') === 'candidat');
};

/** Photographie des éléments qui comptent dans un choix : s'ils bougent, l'accord est à revoir. */
export function valeursDecisives(e: Etat, f: FicheBrute): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  const d = definition(f.type);
  for (const [k, s] of Object.entries(d?.champs ?? {})) if (s.decisif && f.data[k] !== undefined) r[k] = f.data[k];
  if (f.type === 'prestataire') {
    const o = offreCourante(e, f.id);
    if (o) { r.tarif = montantDevis(e, o, null); }
  }
  if (f.type === 'decision') {
    const sujet = f.data.sujet_id ? e.fiches.get(f.data.sujet_id as string) : undefined;
    if (sujet) for (const [k, v] of Object.entries(valeursDecisives(e, sujet))) r[`sujet_${k}`] = v;
  }
  const date = projet(e)?.data.date;
  if (['prestataire', 'devis', 'decision'].includes(f.type) && date) r.date_mariage = date;
  return r;
}
const LIBELLES: Record<string, string> = { tarif: 'Le tarif', date_mariage: 'La date du mariage', retenue: 'L’option retenue' };
const lisible = (cle: string, v: unknown): string => {
  if (v === undefined || v === null) return 'rien';
  if (/tarif$|montant|fixe|prix/.test(cle) && typeof v === 'number') return euros(v);
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return dateMoyenne(v);
  return typeof v === 'object' ? 'le détail des tarifs' : String(v);
};
export function changementsDepuisAccord(e: Etat, f: FicheBrute, fige: Record<string, unknown> | null): string[] {
  if (!fige) return [];
  const actuel = valeursDecisives(e, f);
  return [...new Set([...Object.keys(fige), ...Object.keys(actuel)])].filter((k) => !egal(fige[k], actuel[k])).map((k) => {
    const base = k.replace(/^sujet_/, '');
    const nom = LIBELLES[base] ?? definition(f.type)?.champs[base]?.l ?? definition((e.fiches.get(f.data.sujet_id as string))?.type ?? '')?.champs[base]?.l ?? base;
    return `${nom} : ${lisible(base, fige[k])} → ${lisible(base, actuel[k])}`;
  });
}

export type StatutChoix = 'a_discuter' | 'a_revoir' | 'accord' | 'reserve';
export const LIBELLE_STATUT: Record<StatutChoix, string> = { a_discuter: 'À discuter', a_revoir: 'À revoir', accord: 'Accord à deux', reserve: 'Réservé' };
export type EtatChoix = {
  statut: StatutChoix;
  avis: { profil: Profil; userId: string; avis?: Avis; cache: boolean; accord?: Avis; perime: string[] }[];
  monAvis?: Avis; monAccord?: Avis; attendMoi: boolean; attendAutre: boolean;
};
export function etatChoix(e: Etat, sujetId: string, option = ''): EtatChoix {
  const f = e.fiches.get(sujetId);
  const siens = e.avis.filter((a) => a.sujet_id === sujetId && a.option === option && !a.supprime_le);
  const avis = e.membres.map((m) => {
    const accord = siens.find((a) => a.auteur === m.user_id && a.nature === 'accord');
    return {
      profil: m.profil, userId: m.user_id,
      avis: siens.find((a) => a.auteur === m.user_id && a.nature === 'avis'),
      cache: e.votesCaches.some((v) => v.sujet_id === sujetId && v.option === option && v.auteur === m.user_id),
      accord, perime: accord && f ? changementsDepuisAccord(e, f, accord.fige) : [],
    };
  });
  const reserve = f?.type === 'prestataire' ? f.data.statut === 'retenu' : f?.type === 'devis' ? f.data.statut === 'signe' : f?.type === 'decision' ? !!f.data.reserve : f?.type === 'planche' ? f.data.statut === 'retenue' : false;
  const accords = avis.filter((a) => a.accord);
  const complet = e.membres.length >= 2 && accords.length === e.membres.length;
  const perime = accords.some((a) => a.perime.length);
  const moi = avis.find((a) => a.userId === e.moi);
  const autre = avis.find((a) => a.userId !== e.moi);
  const donne = (a?: (typeof avis)[number]) => !!(a && (a.avis || a.accord || a.cache));
  return {
    statut: perime ? 'a_revoir' : reserve ? 'reserve' : complet ? 'accord' : 'a_discuter',
    avis, monAvis: moi?.avis, monAccord: moi?.accord,
    attendMoi: (donne(autre) && !donne(moi)) || !!moi?.perime.length || (!!autre?.accord && !moi?.accord),
    attendAutre: donne(moi) && !donne(autre),
  };
}

export type Accordance = 'coup_de_coeur' | 'entente' | 'desaccord' | 'incomplet' | 'ecarte';
export function accordance(valeurs: (ValeurAvis | undefined)[]): Accordance {
  if (valeurs.length < 2 || valeurs.some((v) => !v)) return 'incomplet';
  if (valeurs.every((v) => v === 'adore')) return 'coup_de_coeur';
  if (valeurs.every((v) => v === 'sans_moi')) return 'ecarte';
  return valeurs.includes('sans_moi') ? 'desaccord' : 'entente';
}
export const accordanceDe = (e: Etat, sujetId: string, option = '') =>
  accordance(e.membres.map((m) => e.avis.find((a) => a.sujet_id === sujetId && a.option === option && a.auteur === m.user_id && a.nature === 'avis' && !a.supprime_le)?.valeur as ValeurAvis | undefined));

/** Sujets sur lesquels l'autre s'est prononcé et pas moi, ou dont l'accord est à revoir. */
export function attendentMonAvis(e: Etat): { f: FicheBrute; choix: EtatChoix; raison: string }[] {
  const ids = new Set([...e.avis.map((a) => a.sujet_id), ...e.votesCaches.map((v) => v.sujet_id), ...toutes(e, 'decision').map((d) => d.id)]);
  return [...ids].flatMap((id) => {
    const f = e.fiches.get(id);
    if (!f || f.supprime_le || f.data.close || f.type === 'inspiration' || (f.type === 'prestataire' && f.data.statut === 'ecarte')) return [];
    const options = (f.type === 'decision' && Array.isArray(f.data.options) ? (f.data.options as OptionDecision[]).map((o) => o.cle) : []).concat('');
    const etats = options.map((o) => etatChoix(e, id, o));
    const c = etats.find((x) => x.attendMoi);
    if (!c) return [];
    const autre = e.membres.find((m) => m.user_id !== e.moi)?.profil ?? 'L’autre';
    return [{ f, choix: c, raison: c.statut === 'a_revoir' ? 'Un élément important a changé' : `${autre} a donné son avis` }];
  });
}
/** À deux devant le même écran : tout sujet où il manque l'avis de l'un ou de l'autre. */
export function attendentUnAvis(e: Etat, duo: string | null) {
  const mien = attendentMonAvis(e); if (!duo) return mien; const vus = new Set(mien.map((x) => x.f.id));
  return [...mien, ...attendentMonAvis({ ...e, moi: duo }).filter((x) => !vus.has(x.f.id))];
}
export const nomFiche = (e: Etat, f: FicheBrute | Fiche | undefined): string => {
  if (!f) return 'Fiche supprimée';
  const d = f.data as Record<string, unknown>;
  if (f.type === 'devis') {
    const p = fiche(e, 'prestataire', d.prestataire_id as string)?.data.nom;
    return [p, d.libelle].filter(Boolean).join(' · ') || 'Devis';
  }
  if (f.type === 'invite') return `${d.prenom} ${d.nom ?? ''}`.trim();
  if (f.type === 'paiement') return `${(d.libelle as string) ?? 'Paiement'} · ${fiche(e, 'depense', d.depense_id as string)?.data.libelle ?? ''}`;
  if (f.type === 'projet') return 'Notre projet';
  return (d[definition(f.type)?.titre ?? 'nom'] as string) || definition(f.type)?.l || 'Fiche';
};
/** Adresse d'une fiche dans l'app. */
export function lienFiche(f: { type: string; id: string; data?: Record<string, unknown> }): string {
  const x = (f.data ?? {}) as Record<string, string>;
  switch (f.type) {
    case 'prestataire': return `#/prestataires/${f.id}`;
    case 'devis': case 'question': case 'echange': return x.prestataire_id ? `#/prestataires/${x.prestataire_id}` : '#/prestataires';
    case 'tache': return `#/taches/${f.id}`;
    case 'decision': return `#/decider/${f.id}`;
    case 'invite': return `#/invites/${f.id}`;
    case 'foyer': return '#/invites';
    case 'sante': case 'menu': case 'repas_equipe': return '#/invites/repas';
    case 'table': return '#/invites/tables';
    case 'depense': return `#/budget/depense/${f.id}`;
    case 'paiement': return x.depense_id ? `#/budget/depense/${x.depense_id}` : '#/budget';
    case 'poste': case 'contribution': return '#/budget';
    case 'scenario': return `#/budget/scenarios/${f.id}`;
    case 'planche': return `#/style/${f.id}`;
    case 'inspiration': return x.planche_id ? `#/style/${x.planche_id}` : '#/style';
    case 'idee': return '#/a-classer';
    case 'document': return '#/documents';
    case 'deroule': return '#/jour-j';
    case 'rendezvous': return '#/taches';
    case 'moment': case 'projet': return '#/reglages';
    default: return '#/';
  }
}
