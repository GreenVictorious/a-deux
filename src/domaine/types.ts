import type { Donnees, Profil, TypeFiche } from './schema.ts';

export type Fiche<T extends TypeFiche = TypeFiche> = {
  id: string;
  type: T;
  data: Donnees<T>;
  version: number;
  cree_par: string | null;
  cree_le: string;
  modifie_par: string | null;
  modifie_le: string;
  supprime_le: string | null;
  seq?: number;
};
/** Une fiche dont on ne connaît pas encore le type : les champs sont lus par nom. */
export type FicheBrute = Omit<Fiche, 'data' | 'type'> & { type: string; data: Record<string, unknown> };

export type ValeurAvis = 'adore' | 'pourquoi_pas' | 'sans_moi';
export type Avis = {
  id: string;
  sujet_id: string;
  option: string;
  auteur: string;
  nature: 'avis' | 'accord';
  valeur: ValeurAvis | 'oui' | null;
  commentaire: string | null;
  groupe: string | null;
  fige: Record<string, unknown> | null;
  modifie_le: string;
  supprime_le: string | null;
};
export type VoteCache = { sujet_id: string; option: string; auteur: string; groupe: string };
export type Devoilement = { groupe: string; auteur: string; le: string };
export type Membre = { user_id: string; profil: Profil; encre: string; vu_seq: number };

export type Operation =
  | { action: 'creer'; type: string; id: string; champs: Record<string, unknown> }
  | { action: 'modifier'; type?: string; id: string; champs: Record<string, unknown>; avant?: Record<string, unknown>; base?: number; strict?: boolean }
  | { action: 'supprimer'; type?: string; id: string; base?: number }
  | { action: 'restaurer'; type?: string; id: string };

/** Un lot est tout ou rien, et sa clé garantit qu'il n'est exécuté qu'une fois. */
export type Lot = {
  cle: string;
  operations: Operation[];
  contrat?: unknown;
  proposition_id?: string;
};

export type Conflit = { id: string; type?: string; champ: string | null; actuel?: unknown; propose?: unknown; version?: number; motif?: string };
export type Recu = {
  cle: string;
  statut: 'applique' | 'deja_applique' | 'cle_reutilisee' | 'conflit' | 'refuse';
  message?: string;
  conflits?: Conflit[];
  fiches?: FicheBrute[];
  lot?: string;
  seq?: number;
};

export type Changement = { avant?: unknown; apres?: unknown };
export type EntreeJournal = {
  id: number;
  seq: number;
  lot: string;
  fiche_id: string;
  type: string;
  action: 'creer' | 'modifier' | 'supprimer' | 'restaurer';
  changements: Record<string, Changement>;
  auteur: string | null;
  canal: string;
  client: string | null;
  le: string;
  annule_lot: string | null;
  version_apres: number;
};

export type Proposition = {
  id: string;
  cle: string;
  contrat: OperationContrat;
  auteur: string;
  client: string | null;
  statut: 'en_attente' | 'acceptee' | 'refusee';
  cree_le: string;
  traite_le: string | null;
};
export type AccesAssistant = {
  id: string; user_id: string; client_id: string; nom: string; portee: 'lecture' | 'ecriture'; cree_le: string; revoque_le: string | null; dernier_usage: string | null;
};

export type OperationContrat = {
  id: string;
  type: string;
  target_id?: string;
  expected_version?: number;
  data: Record<string, unknown>;
};

/** Ce que le domaine connaît : jamais d'accès réseau, uniquement des données. */
export type Etat = {
  espace: { id: string; nom: string; seq: number; /** Dernière copie de secours, faite par l'un ou l'autre. */ sauvegarde_le?: string | null };
  moi: string;
  membres: Membre[];
  fiches: Map<string, FicheBrute>;
  avis: Avis[];
  votesCaches: VoteCache[];
  devoilements: Devoilement[];
  journal: EntreeJournal[];
  propositions: Proposition[];
  acces: AccesAssistant[];
};

export const etatVide = (moi = ''): Etat => ({
  espace: { id: '', nom: '', seq: 0 }, moi, membres: [], fiches: new Map(), avis: [], votesCaches: [], devoilements: [], journal: [], propositions: [], acces: [],
});

const memo = new WeakMap<Map<string, FicheBrute>, Map<string, FicheBrute[]>>();
/** Toutes les fiches vivantes d'un type. Mémorisé tant que la collection ne change pas. */
export function toutes<T extends TypeFiche>(e: Etat, type: T): Fiche<T>[] {
  let index = memo.get(e.fiches);
  if (!index) {
    index = new Map();
    for (const f of e.fiches.values()) {
      if (f.supprime_le) continue;
      const l = index.get(f.type);
      if (l) l.push(f); else index.set(f.type, [f]);
    }
    memo.set(e.fiches, index);
  }
  return (index.get(type) ?? []) as unknown as Fiche<T>[];
}
export function fiche<T extends TypeFiche>(e: Etat, type: T, id: string | null | undefined): Fiche<T> | undefined {
  const f = id ? e.fiches.get(id) : undefined;
  return f && f.type === type && !f.supprime_le ? (f as unknown as Fiche<T>) : undefined;
}
export const projet = (e: Etat): Fiche<'projet'> | undefined => toutes(e, 'projet')[0];
export const profilDe = (e: Etat, userId: string | null | undefined): Profil | undefined => e.membres.find((m) => m.user_id === userId)?.profil;
export const monProfil = (e: Etat): Profil | undefined => profilDe(e, e.moi);
export const autreMembre = (e: Etat): Membre | undefined => e.membres.find((m) => m.user_id !== e.moi);
