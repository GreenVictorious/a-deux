/**
 * Appliquer des opérations sur des fiches, champ par champ.
 *
 * Deux usages : l'affichage immédiat avant la réponse du serveur, et l'espace de démonstration.
 * La référence reste la fonction SQL `appliquer_lots`, qui suit exactement les mêmes règles.
 */
import type { Conflit, FicheBrute, Lot, Operation } from './types.ts';
import { validerChamps } from './validation.ts';

export const egal = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if ((a ?? null) === null && (b ?? null) === null) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  return stable(a) === stable(b);
};
/** Sérialisation indépendante de l'ordre des clés. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export function lire(data: Record<string, unknown>, cle: string): unknown {
  const i = cle.indexOf('.');
  if (i < 0) return data[cle];
  return (data[cle.slice(0, i)] as Record<string, unknown> | undefined)?.[cle.slice(i + 1)];
}
export function ecrire(data: Record<string, unknown>, cle: string, valeur: unknown): Record<string, unknown> {
  const vide = valeur === null || valeur === undefined;
  const i = cle.indexOf('.');
  const copie = { ...data };
  if (i < 0) {
    if (vide) delete copie[cle]; else copie[cle] = valeur;
    return copie;
  }
  const racine = cle.slice(0, i);
  const carte = { ...((copie[racine] as Record<string, unknown>) ?? {}) };
  if (vide) delete carte[cle.slice(i + 1)]; else carte[cle.slice(i + 1)] = valeur;
  copie[racine] = carte;
  return copie;
}

export class ErreurLot extends Error {
  conflits: Conflit[];
  constructor(message: string, conflits: Conflit[] = []) { super(message); this.conflits = conflits; }
}

export type Contexte = { auteur: string; le: string; /** ignorer les conflits : affichage optimiste */ souple?: boolean };

export function appliquerOperation(fiches: Map<string, FicheBrute>, op: Operation, ctx: Contexte): FicheBrute | null {
  const f = fiches.get(op.id);
  if (op.action === 'creer') {
    if (f) { if (ctx.souple) return null; throw new ErreurLot('Cette fiche existe déjà', [{ id: op.id, champ: null, motif: 'existe' }]); }
    const err = validerChamps(op.type, op.champs, true);
    if (err.length && !ctx.souple) throw new ErreurLot(err[0].message);
    const n: FicheBrute = {
      id: op.id, type: op.type, data: Object.fromEntries(Object.entries(op.champs).filter(([, v]) => v !== null && v !== undefined)),
      version: 1, cree_par: ctx.auteur, cree_le: ctx.le, modifie_par: ctx.auteur, modifie_le: ctx.le, supprime_le: null,
    };
    fiches.set(op.id, n);
    return n;
  }
  if (!f) { if (ctx.souple) return null; throw new ErreurLot('Fiche introuvable', [{ id: op.id, champ: null, motif: 'introuvable' }]); }

  let suite: FicheBrute;
  if (op.action === 'supprimer') suite = { ...f, supprime_le: ctx.le };
  else if (op.action === 'restaurer') suite = { ...f, supprime_le: null };
  else {
    if (f.supprime_le && !ctx.souple) throw new ErreurLot('Cette fiche a été supprimée', [{ id: op.id, type: f.type, champ: null, motif: 'supprimee' }]);
    if (!ctx.souple) {
      const err = validerChamps(f.type, op.champs, false);
      if (err.length) throw new ErreurLot(err[0].message);
      if (op.strict && op.base !== f.version) throw new ErreurLot('La fiche a changé depuis', [{ id: f.id, type: f.type, champ: null, version: f.version, motif: 'version' }]);
      const conflits: Conflit[] = [];
      for (const [cle, valeur] of Object.entries(op.champs)) {
        const actuel = lire(f.data, cle);
        if (op.avant && cle in op.avant && !egal(actuel, op.avant[cle]) && !egal(actuel, valeur)) {
          conflits.push({ id: f.id, type: f.type, champ: cle, actuel, propose: valeur, version: f.version, motif: 'champ' });
        }
      }
      if (conflits.length) throw new ErreurLot('Ce champ a été modifié entre-temps', conflits);
    }
    let data = f.data;
    for (const [cle, valeur] of Object.entries(op.champs)) data = ecrire(data, cle, valeur);
    suite = { ...f, data };
  }
  suite = { ...suite, version: f.version + 1, modifie_par: ctx.auteur, modifie_le: ctx.le };
  fiches.set(op.id, suite);
  return suite;
}

export function appliquerLot(fiches: Map<string, FicheBrute>, lot: Lot, ctx: Contexte): { fiches: Map<string, FicheBrute>; changees: FicheBrute[] } {
  const copie = new Map(fiches);
  const changees = new Map<string, FicheBrute>();
  for (const op of lot.operations) {
    const r = appliquerOperation(copie, op, ctx);
    if (r) changees.set(r.id, r);
  }
  return { fiches: copie, changees: [...changees.values()] };
}
